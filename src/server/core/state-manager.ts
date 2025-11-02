/**
 * State management system for the Collaborative Logic Puzzle game
 * Handles move acceptance logic, voting thresholds, and branching logic
 */

import { Move, Puzzle, PuzzleState, Branch } from '../../shared/types/models.js';
import { ValidationErrorCode, ValidationResult } from '../../shared/types/validation.js';
import { PuzzleStateManager } from './puzzle-state-manager.js';
import { MoveValidator } from './move-validator.js';
import { ApiError, ErrorLogger } from '../middleware/errorHandler.js';
import { OperationMonitor } from './operation-monitor.js';
import { ErrorRecoveryManager } from './error-recovery.js';

export class StateManager {
  /**
   * Processes a move for potential acceptance based on voting thresholds with error recovery
   */
  static async processMoveForAcceptance(
    move: Move,
    puzzle: Puzzle,
    redis: any
  ): Promise<{ accepted: boolean; updatedState?: PuzzleState; validation: ValidationResult }> {
    const operationId = OperationMonitor.startOperation('move_acceptance', {
      puzzleId: puzzle.id,
      moveId: move.id,
    });

    try {
      ErrorLogger.debug('Processing move for acceptance', {
        puzzleId: puzzle.id,
        moveId: move.id,
        netVotes: move.votes.upvotes - move.votes.downvotes,
      });

      // Check state integrity first and attempt recovery if needed
      const integrityResult = await ErrorRecoveryManager.checkStateIntegrity(puzzle.id, redis);

      if (!integrityResult.isValid && integrityResult.severity === 'critical') {
        ErrorLogger.warn('Critical state corruption detected, attempting recovery', {
          puzzleId: puzzle.id,
          issues: integrityResult.issues.length,
        });

        const recoveryResult = await ErrorRecoveryManager.attemptAutoRecovery(
          puzzle.id,
          integrityResult.issues.filter((i) => i.severity === 'critical'),
          redis
        );

        if (!recoveryResult.success) {
          await OperationMonitor.completeOperation(
            operationId,
            'move_acceptance',
            false,
            redis,
            'STATE_CORRUPTION',
            'Failed to recover from state corruption'
          );

          return {
            accepted: false,
            validation: {
              isValid: false,
              errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
              message: 'Puzzle state is corrupted and could not be recovered',
            },
          };
        }
      }

      // Get current puzzle state
      const { state, validation: stateValidation } = await PuzzleStateManager.getPuzzleState(
        puzzle.id,
        redis
      );

      if (!state) {
        await OperationMonitor.completeOperation(
          operationId,
          'move_acceptance',
          false,
          redis,
          'STATE_NOT_FOUND',
          'Puzzle state not found'
        );

        return { accepted: false, validation: stateValidation };
      }

      // Check if puzzle is still active
      if (puzzle.status !== 'active') {
        await OperationMonitor.completeOperation(
          operationId,
          'move_acceptance',
          false,
          redis,
          'PUZZLE_INACTIVE',
          'Puzzle is not active'
        );

        return {
          accepted: false,
          validation: {
            isValid: false,
            errorCode: ValidationErrorCode.PUZZLE_INACTIVE,
            message: 'Puzzle is not active',
          },
        };
      }

      // Check voting threshold
      const netVotes = move.votes.upvotes - move.votes.downvotes;
      const meetsThreshold = netVotes >= puzzle.config.upvoteThreshold;

      if (!meetsThreshold) {
        await OperationMonitor.completeOperation(
          operationId,
          'move_acceptance',
          true,
          redis,
          undefined,
          undefined,
          { reason: 'insufficient_votes', netVotes, threshold: puzzle.config.upvoteThreshold }
        );

        return {
          accepted: false,
          validation: {
            isValid: true,
            message: `Move needs ${puzzle.config.upvoteThreshold - netVotes} more net votes for acceptance`,
          },
        };
      }

      // Check time window if configured
      const hoursSinceSubmission = (Date.now() - move.submittedAt.getTime()) / (1000 * 60 * 60);
      if (puzzle.config.timeWindow > 0 && hoursSinceSubmission < puzzle.config.timeWindow) {
        return {
          accepted: false,
          validation: {
            isValid: true,
            message: `Move must wait ${puzzle.config.timeWindow - hoursSinceSubmission} more hours before acceptance`,
          },
        };
      }

      // Validate move logic one more time before acceptance
      const moveValidation = MoveValidator.validateMove(
        this.reconstructMoveText(move),
        puzzle,
        state
      );

      if (!moveValidation.isValid) {
        return {
          accepted: false,
          validation: {
            isValid: false,
            errorCode: ValidationErrorCode.LOGICAL_CONTRADICTION,
            message: 'Move failed validation check',
            details: {
              formatErrors: moveValidation.formatErrors,
              logicErrors: moveValidation.logicErrors,
            },
          },
        };
      }

      // Accept the move
      const acceptedMove: Move = {
        ...move,
        status: 'accepted',
      };

      const { updatedState, validation: updateValidation } =
        await PuzzleStateManager.addAcceptedMove(puzzle.id, acceptedMove, redis);

      if (!updatedState) {
        return { accepted: false, validation: updateValidation };
      }

      return {
        accepted: true,
        updatedState,
        validation: {
          isValid: true,
          message: 'Move accepted successfully',
        },
      };
    } catch (error) {
      return {
        accepted: false,
        validation: {
          isValid: false,
          errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
          message: 'Failed to process move for acceptance',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      };
    }
  }

  /**
   * Handles branching logic for alternative reasoning paths
   */
  static async createAlternativeBranch(
    originalMove: Move,
    alternativeMove: Move,
    puzzle: Puzzle,
    redis: any
  ): Promise<{ branch: Branch | null; validation: ValidationResult }> {
    try {
      if (!puzzle.config.allowBranching) {
        return {
          branch: null,
          validation: {
            isValid: false,
            errorCode: ValidationErrorCode.UNAUTHORIZED_ACTION,
            message: 'Branching is not allowed for this puzzle',
          },
        };
      }

      // Get current puzzle state
      const { state, validation: stateValidation } = await PuzzleStateManager.getPuzzleState(
        puzzle.id,
        redis
      );

      if (!state) {
        return { branch: null, validation: stateValidation };
      }

      // Validate that both moves respond to the same parent
      if (originalMove.respondsTo !== alternativeMove.respondsTo) {
        return {
          branch: null,
          validation: {
            isValid: false,
            errorCode: ValidationErrorCode.INVALID_REFERENCE,
            message: 'Alternative move must respond to the same parent as original move',
          },
        };
      }

      // Create new branch
      const { branch, validation: branchValidation } = await PuzzleStateManager.createBranch(
        puzzle.id,
        originalMove.respondsTo,
        redis
      );

      if (!branch) {
        return { branch: null, validation: branchValidation };
      }

      // Add alternative move to the branch
      const branchedMove: Move = {
        ...alternativeMove,
        branchId: branch.id,
        status: 'pending',
      };

      // Update branch with the alternative move
      const updatedBranch: Branch = {
        ...branch,
        moves: [branchedMove],
      };

      // Update puzzle state with the new branch
      const updatedState: PuzzleState = {
        ...state,
        branches: state.branches.map((b) => (b.id === branch.id ? updatedBranch : b)),
      };

      const saveResult = await PuzzleStateManager.savePuzzleState(updatedState, redis);

      if (!saveResult.isValid) {
        return { branch: null, validation: saveResult };
      }

      return {
        branch: updatedBranch,
        validation: {
          isValid: true,
          message: 'Alternative branch created successfully',
        },
      };
    } catch (error) {
      return {
        branch: null,
        validation: {
          isValid: false,
          errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
          message: 'Failed to create alternative branch',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      };
    }
  }

  /**
   * Merges branches when they converge on the same logical conclusion
   */
  static async mergeBranches(
    puzzleId: string,
    sourceBranchId: string,
    targetBranchId: string,
    redis: any
  ): Promise<{ mergedBranch: Branch | null; validation: ValidationResult }> {
    try {
      const { state, validation: stateValidation } = await PuzzleStateManager.getPuzzleState(
        puzzleId,
        redis
      );

      if (!state) {
        return { mergedBranch: null, validation: stateValidation };
      }

      const sourceBranch = state.branches.find((b) => b.id === sourceBranchId);
      const targetBranch = state.branches.find((b) => b.id === targetBranchId);

      if (!sourceBranch || !targetBranch) {
        return {
          mergedBranch: null,
          validation: {
            isValid: false,
            errorCode: ValidationErrorCode.MOVE_NOT_FOUND,
            message: 'One or both branches not found',
          },
        };
      }

      // Check if branches can be merged (similar conclusions)
      const canMerge = this.canMergeBranches(sourceBranch, targetBranch);

      if (!canMerge) {
        return {
          mergedBranch: null,
          validation: {
            isValid: false,
            errorCode: ValidationErrorCode.LOGICAL_CONTRADICTION,
            message: 'Branches have incompatible conclusions and cannot be merged',
          },
        };
      }

      // Merge branches
      const mergedBranch: Branch = {
        ...targetBranch,
        moves: [...targetBranch.moves, ...sourceBranch.moves],
        mergedWith: sourceBranchId,
      };

      // Mark source branch as inactive
      const inactiveBranch: Branch = {
        ...sourceBranch,
        isActive: false,
        mergedWith: targetBranchId,
      };

      // Update puzzle state
      const updatedState: PuzzleState = {
        ...state,
        branches: state.branches.map((b) => {
          if (b.id === targetBranchId) return mergedBranch;
          if (b.id === sourceBranchId) return inactiveBranch;
          return b;
        }),
      };

      const saveResult = await PuzzleStateManager.savePuzzleState(updatedState, redis);

      if (!saveResult.isValid) {
        return { mergedBranch: null, validation: saveResult };
      }

      return {
        mergedBranch,
        validation: {
          isValid: true,
          message: 'Branches merged successfully',
        },
      };
    } catch (error) {
      return {
        mergedBranch: null,
        validation: {
          isValid: false,
          errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
          message: 'Failed to merge branches',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      };
    }
  }

  /**
   * Updates move votes and checks for acceptance
   */
  static async updateMoveVotes(
    moveId: string,
    upvotes: number,
    downvotes: number,
    puzzle: Puzzle,
    redis: any
  ): Promise<{ moveAccepted: boolean; updatedState?: PuzzleState; validation: ValidationResult }> {
    try {
      const { state, validation: stateValidation } = await PuzzleStateManager.getPuzzleState(
        puzzle.id,
        redis
      );

      if (!state) {
        return { moveAccepted: false, validation: stateValidation };
      }

      // Find the move in pending moves or branches
      let targetMove: Move | null = null;

      // Check main pending moves first
      for (const move of state.acceptedMoves) {
        if (move.id === moveId && move.status === 'pending') {
          targetMove = move;
          break;
        }
      }

      // Check branch moves if not found in main moves
      if (!targetMove) {
        for (const branch of state.branches) {
          const branchMove = branch.moves.find((m) => m.id === moveId);
          if (branchMove) {
            targetMove = branchMove;
            break;
          }
        }
      }

      if (!targetMove) {
        return {
          moveAccepted: false,
          validation: {
            isValid: false,
            errorCode: ValidationErrorCode.MOVE_NOT_FOUND,
            message: 'Move not found',
          },
        };
      }

      // Update vote counts
      const updatedMove: Move = {
        ...targetMove,
        votes: { upvotes, downvotes },
      };

      // Check if move should be accepted
      const { accepted, updatedState, validation } = await this.processMoveForAcceptance(
        updatedMove,
        puzzle,
        redis
      );

      return {
        moveAccepted: accepted,
        ...(updatedState && { updatedState }),
        validation,
      };
    } catch (error) {
      return {
        moveAccepted: false,
        validation: {
          isValid: false,
          errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
          message: 'Failed to update move votes',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      };
    }
  }

  /**
   * Checks if two branches can be merged based on their conclusions
   */
  private static canMergeBranches(branch1: Branch, branch2: Branch): boolean {
    if (branch1.moves.length === 0 || branch2.moves.length === 0) {
      return false;
    }

    // Get the latest moves from each branch
    const latestMove1 = branch1.moves[branch1.moves.length - 1];
    const latestMove2 = branch2.moves[branch2.moves.length - 1];

    if (!latestMove1 || !latestMove2) {
      return false;
    }

    // Simple similarity check for conclusions
    const similarity = this.calculateTextSimilarity(latestMove1.claim, latestMove2.claim);

    // Branches can merge if their latest claims are similar enough
    return similarity > 0.7;
  }

  /**
   * Calculates text similarity between two strings
   */
  private static calculateTextSimilarity(text1: string, text2: string): number {
    const words1 = text1
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word.length > 3);
    const words2 = text2
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word.length > 3);

    if (words1.length === 0 || words2.length === 0) {
      return 0;
    }

    const commonWords = words1.filter((word) => words2.includes(word));
    return commonWords.length / Math.max(words1.length, words2.length);
  }

  /**
   * Reconstructs move text from Move object for validation
   */
  private static reconstructMoveText(move: Move): string {
    return `Move ${move.moveNumber} — ${move.claim} — Reason: ${move.reason} — Responds to: ${move.respondsTo}`;
  }
}
