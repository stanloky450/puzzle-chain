/**
 * Puzzle state management with Redis persistence
 * Handles puzzle state storage, retrieval, and updates
 */

import { Puzzle, PuzzleState, Move, Branch } from '../../shared/types/models.js';
import { ValidationErrorCode, ValidationResult } from '../../shared/types/validation.js';

export class PuzzleStateManager {
  private static readonly PUZZLE_KEY_PREFIX = 'puzzle:';
  private static readonly STATE_KEY_PREFIX = 'state:';

  /**
   * Saves a puzzle to Redis
   */
  static async savePuzzle(puzzle: Puzzle, redis: any): Promise<ValidationResult> {
    try {
      const key = `${this.PUZZLE_KEY_PREFIX}${puzzle.id}`;
      const serializedPuzzle = JSON.stringify({
        ...puzzle,
        createdAt: puzzle.createdAt.toISOString(),
        solvedAt: puzzle.solvedAt?.toISOString(),
      });

      await redis.set(key, serializedPuzzle);

      return {
        isValid: true,
        message: 'Puzzle saved successfully',
      };
    } catch (error) {
      return {
        isValid: false,
        errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
        message: 'Failed to save puzzle',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      };
    }
  }

  /**
   * Retrieves a puzzle from Redis
   */
  static async getPuzzle(
    puzzleId: string,
    redis: any
  ): Promise<{ puzzle: Puzzle | null; validation: ValidationResult }> {
    try {
      const key = `${this.PUZZLE_KEY_PREFIX}${puzzleId}`;
      const serializedPuzzle = await redis.get(key);

      if (!serializedPuzzle) {
        return {
          puzzle: null,
          validation: {
            isValid: false,
            errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
            message: 'Puzzle not found',
          },
        };
      }

      const puzzleData = JSON.parse(serializedPuzzle);
      const puzzle: Puzzle = {
        ...puzzleData,
        createdAt: new Date(puzzleData.createdAt),
        solvedAt: puzzleData.solvedAt ? new Date(puzzleData.solvedAt) : undefined,
      };

      return {
        puzzle,
        validation: {
          isValid: true,
          message: 'Puzzle retrieved successfully',
        },
      };
    } catch (error) {
      return {
        puzzle: null,
        validation: {
          isValid: false,
          errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
          message: 'Failed to retrieve puzzle',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      };
    }
  }

  /**
   * Saves puzzle state to Redis
   */
  static async savePuzzleState(state: PuzzleState, redis: any): Promise<ValidationResult> {
    try {
      const key = `${this.STATE_KEY_PREFIX}${state.puzzleId}`;
      const serializedState = JSON.stringify(state);

      await redis.set(key, serializedState);

      return {
        isValid: true,
        message: 'Puzzle state saved successfully',
      };
    } catch (error) {
      return {
        isValid: false,
        errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
        message: 'Failed to save puzzle state',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      };
    }
  }

  /**
   * Retrieves puzzle state from Redis
   */
  static async getPuzzleState(
    puzzleId: string,
    redis: any
  ): Promise<{ state: PuzzleState | null; validation: ValidationResult }> {
    try {
      const key = `${this.STATE_KEY_PREFIX}${puzzleId}`;
      const serializedState = await redis.get(key);

      if (!serializedState) {
        return {
          state: null,
          validation: {
            isValid: false,
            errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
            message: 'Puzzle state not found',
          },
        };
      }

      const state: PuzzleState = JSON.parse(serializedState);

      return {
        state,
        validation: {
          isValid: true,
          message: 'Puzzle state retrieved successfully',
        },
      };
    } catch (error) {
      return {
        state: null,
        validation: {
          isValid: false,
          errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
          message: 'Failed to retrieve puzzle state',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      };
    }
  }

  /**
   * Adds a pending move to the puzzle state
   */
  static async addPendingMove(
    puzzleId: string,
    move: Move,
    redis: any
  ): Promise<{ validation: ValidationResult }> {
    try {
      // For now, we'll just store the move separately and not add it to the main state
      // until it's accepted. This is a simple implementation.
      const moveKey = `pending_move:${move.id}`;
      await redis.set(moveKey, JSON.stringify(move));

      return {
        validation: {
          isValid: true,
          message: 'Pending move stored successfully',
        },
      };
    } catch (error) {
      return {
        validation: {
          isValid: false,
          errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
          message: 'Failed to store pending move',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      };
    }
  }

  /**
   * Adds an accepted move to the puzzle state
   */
  static async addAcceptedMove(
    puzzleId: string,
    move: Move,
    redis: any
  ): Promise<{ updatedState: PuzzleState | null; validation: ValidationResult }> {
    try {
      const { state, validation } = await this.getPuzzleState(puzzleId, redis);

      if (!state) {
        return { updatedState: null, validation };
      }

      // Update the state with the new accepted move
      const updatedState: PuzzleState = {
        ...state,
        acceptedMoves: [...state.acceptedMoves, move],
        currentLogicalState: [...state.currentLogicalState, move.claim],
      };

      // Update remaining goals based on the move
      updatedState.remainingGoals = this.updateRemainingGoals(state.remainingGoals, move.claim);

      // Check if puzzle is solved
      if (updatedState.remainingGoals.length === 0) {
        updatedState.isSolved = true;
        updatedState.solutionPath = updatedState.acceptedMoves.map((m) => m.id);
      }

      const saveResult = await this.savePuzzleState(updatedState, redis);

      if (!saveResult.isValid) {
        return { updatedState: null, validation: saveResult };
      }

      return {
        updatedState,
        validation: {
          isValid: true,
          message: 'Move added to puzzle state successfully',
        },
      };
    } catch (error) {
      return {
        updatedState: null,
        validation: {
          isValid: false,
          errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
          message: 'Failed to add move to puzzle state',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      };
    }
  }

  /**
   * Creates a new branch in the puzzle state
   */
  static async createBranch(
    puzzleId: string,
    parentMoveId: string,
    redis: any
  ): Promise<{ branch: Branch | null; validation: ValidationResult }> {
    try {
      const { state, validation } = await this.getPuzzleState(puzzleId, redis);

      if (!state) {
        return { branch: null, validation };
      }

      const branchId = this.generateBranchId();
      const branch: Branch = {
        id: branchId,
        puzzleId,
        parentMoveId,
        moves: [],
        isActive: true,
      };

      const updatedState: PuzzleState = {
        ...state,
        branches: [...state.branches, branch],
      };

      const saveResult = await this.savePuzzleState(updatedState, redis);

      if (!saveResult.isValid) {
        return { branch: null, validation: saveResult };
      }

      return {
        branch,
        validation: {
          isValid: true,
          message: 'Branch created successfully',
        },
      };
    } catch (error) {
      return {
        branch: null,
        validation: {
          isValid: false,
          errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
          message: 'Failed to create branch',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      };
    }
  }

  /**
   * Gets branch state for a specific branch
   */
  static async getBranchState(
    puzzleId: string,
    branchId: string,
    redis: any
  ): Promise<{ branch: Branch | null; validation: ValidationResult }> {
    try {
      const { state, validation } = await this.getPuzzleState(puzzleId, redis);

      if (!state) {
        return { branch: null, validation };
      }

      const branch = state.branches.find((b) => b.id === branchId);

      if (!branch) {
        return {
          branch: null,
          validation: {
            isValid: false,
            errorCode: ValidationErrorCode.MOVE_NOT_FOUND,
            message: 'Branch not found',
          },
        };
      }

      return {
        branch,
        validation: {
          isValid: true,
          message: 'Branch retrieved successfully',
        },
      };
    } catch (error) {
      return {
        branch: null,
        validation: {
          isValid: false,
          errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
          message: 'Failed to retrieve branch state',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      };
    }
  }

  /**
   * Marks a puzzle as solved
   */
  static async markPuzzleSolved(
    puzzleId: string,
    solutionPath: string[],
    redis: any
  ): Promise<ValidationResult> {
    try {
      const { puzzle, validation: puzzleValidation } = await this.getPuzzle(puzzleId, redis);

      if (!puzzle) {
        return puzzleValidation;
      }

      const solvedPuzzle: Puzzle = {
        ...puzzle,
        status: 'solved',
        solvedAt: new Date(),
      };

      const puzzleSaveResult = await this.savePuzzle(solvedPuzzle, redis);

      if (!puzzleSaveResult.isValid) {
        return puzzleSaveResult;
      }

      // Update puzzle state
      const { state, validation: stateValidation } = await this.getPuzzleState(puzzleId, redis);

      if (!state) {
        return stateValidation;
      }

      const solvedState: PuzzleState = {
        ...state,
        isSolved: true,
        solutionPath,
        remainingGoals: [],
      };

      return await this.savePuzzleState(solvedState, redis);
    } catch (error) {
      return {
        isValid: false,
        errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
        message: 'Failed to mark puzzle as solved',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      };
    }
  }

  /**
   * Updates remaining goals based on a new claim
   */
  private static updateRemainingGoals(currentGoals: string[], newClaim: string): string[] {
    // Simple keyword-based goal completion check
    const claimLower = newClaim.toLowerCase();

    return currentGoals.filter((goal) => {
      const goalLower = goal.toLowerCase();
      const goalKeywords = goalLower.split(/\s+/).filter((word) => word.length > 3);
      const claimKeywords = claimLower.split(/\s+/).filter((word) => word.length > 3);

      // If claim contains significant keywords from the goal, consider it addressed
      const matchingKeywords = goalKeywords.filter((keyword) =>
        claimKeywords.some(
          (claimKeyword) => claimKeyword.includes(keyword) || keyword.includes(claimKeyword)
        )
      );

      // Goal is considered addressed if more than 50% of its keywords are matched
      return matchingKeywords.length < goalKeywords.length * 0.5;
    });
  }

  /**
   * Generates a unique branch ID
   */
  private static generateBranchId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 6);
    return `branch_${timestamp}_${random}`;
  }
}
