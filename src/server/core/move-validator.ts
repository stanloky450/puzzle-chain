/**
 * Move validation system for the Collaborative Logic Puzzle game
 * Handles move format parsing, logical consistency checking, and contradiction detection
 */

import { Move, Puzzle, PuzzleState } from '../../shared/types/models.js';
import {
  MoveFormatValidation,
  LogicalConsistencyValidation,
  Contradiction,
} from '../../shared/types/validation.js';
import { MoveValidationResult } from '../../shared/types/api.js';
import { ApiError, ErrorLogger } from '../middleware/errorHandler.js';
import { OperationMonitor } from './operation-monitor.js';

export class MoveValidator {
  private static readonly MOVE_FORMAT_REGEX =
    /^Move\s+(\d+)\s*—\s*(.+?)\s*—\s*Reason:\s*(.+?)\s*—\s*Responds\s+to:\s*(.+)$/i;

  /**
   * Validates a move's format and logical consistency with monitoring
   */
  static validateMove(
    moveText: string,
    puzzle: Puzzle,
    puzzleState: PuzzleState,
    redis?: any
  ): MoveValidationResult {
    const operationId = OperationMonitor.startOperation('move_validation', {
      puzzleId: puzzle.id,
      moveLength: moveText.length,
    });

    try {
      ErrorLogger.debug('Starting move validation', {
        puzzleId: puzzle.id,
        moveText: moveText.substring(0, 100) + (moveText.length > 100 ? '...' : ''),
      });

      const formatValidation = this.validateMoveFormat(moveText);
      const logicValidation = formatValidation.hasValidStructure
        ? this.validateLogicalConsistency(moveText, puzzle, puzzleState)
        : { isConsistent: true, contradictions: [], warnings: [] };

      const result: MoveValidationResult = {
        isValid: formatValidation.hasValidStructure && logicValidation.isConsistent,
        formatErrors: formatValidation.errors,
        logicErrors: logicValidation.contradictions.map((c) => c.description),
        contradictions: logicValidation.contradictions.map((c) => c.description),
        warnings: logicValidation.warnings,
      };

      const success = result.isValid;
      const errorCode = !success
        ? formatValidation.errors.length > 0
          ? 'FORMAT_ERROR'
          : 'LOGIC_ERROR'
        : undefined;

      if (redis) {
        OperationMonitor.completeOperation(
          operationId,
          'move_validation',
          success,
          redis,
          errorCode,
          !success ? 'Move validation failed' : undefined,
          {
            formatErrors: formatValidation.errors.length,
            logicErrors: logicValidation.contradictions.length,
          }
        ).catch((err) => ErrorLogger.error('Failed to record operation', err));
      }

      if (!success) {
        ErrorLogger.info('Move validation failed', {
          puzzleId: puzzle.id,
          formatErrors: formatValidation.errors,
          logicErrors: logicValidation.contradictions.map((c) => c.description),
        });
      }

      return result;
    } catch (error) {
      ErrorLogger.error('Error during move validation', error, {
        puzzleId: puzzle.id,
      });

      if (redis) {
        OperationMonitor.recordFailure(
          operationId,
          'move_validation',
          error instanceof Error ? error : new Error(String(error)),
          redis
        ).catch((err) => ErrorLogger.error('Failed to record operation failure', err));
      }

      // Return a failed validation result instead of throwing
      return {
        isValid: false,
        formatErrors: ['Internal validation error occurred'],
        logicErrors: [],
        contradictions: [],
        warnings: [],
      };
    }
  }

  /**
   * Parses and validates move format
   */
  static validateMoveFormat(moveText: string): MoveFormatValidation {
    const errors: string[] = [];

    if (!moveText || moveText.trim().length === 0) {
      return {
        hasValidStructure: false,
        hasClaim: false,
        hasReason: false,
        hasRespondsTo: false,
        errors: ['Move text cannot be empty'],
      };
    }

    const match = moveText.match(this.MOVE_FORMAT_REGEX);

    if (!match) {
      errors.push(
        'Move must follow format: "Move # — [Claim] — Reason: [justification] — Responds to: [prior move]"'
      );

      // Provide more specific feedback
      if (!moveText.includes('Move ')) {
        errors.push('Move must start with "Move" followed by a number');
      }
      if (!moveText.includes('Reason:')) {
        errors.push('Move must include "Reason:" section');
      }
      if (!moveText.includes('Responds to:')) {
        errors.push('Move must include "Responds to:" section');
      }

      return {
        hasValidStructure: false,
        hasClaim: false,
        hasReason: false,
        hasRespondsTo: false,
        errors,
      };
    }

    const [, moveNumber, claim, reason, respondsTo] = match;

    // Validate move number
    const moveNum = parseInt(moveNumber || '');
    if (isNaN(moveNum) || moveNum < 1) {
      errors.push('Move number must be a positive integer');
    }

    // Validate claim
    const trimmedClaim = (claim || '').trim();
    if (trimmedClaim.length === 0) {
      errors.push('Claim cannot be empty');
    } else if (trimmedClaim.length < 10) {
      errors.push('Claim is too short - provide more detail');
    } else if (trimmedClaim.length > 500) {
      errors.push('Claim is too long (maximum 500 characters)');
    }

    // Validate reason
    const trimmedReason = (reason || '').trim();
    if (trimmedReason.length === 0) {
      errors.push('Reason cannot be empty');
    } else if (trimmedReason.length < 20) {
      errors.push('Reason is too short - provide more justification');
    } else if (trimmedReason.length > 1000) {
      errors.push('Reason is too long (maximum 1000 characters)');
    }

    // Validate responds to
    const trimmedRespondsTo = (respondsTo || '').trim();
    if (trimmedRespondsTo.length === 0) {
      errors.push('Responds to cannot be empty');
    }

    return {
      hasValidStructure: errors.length === 0,
      hasClaim: trimmedClaim.length > 0,
      hasReason: trimmedReason.length > 0,
      hasRespondsTo: trimmedRespondsTo.length > 0,
      errors,
    };
  }

  /**
   * Parses a move text into structured data
   */
  static parseMove(moveText: string, puzzleId: string, author: string): Move | null {
    const match = moveText.match(this.MOVE_FORMAT_REGEX);

    if (!match) {
      return null;
    }

    const [, moveNumber, claim, reason, respondsTo] = match;

    return {
      id: this.generateMoveId(),
      puzzleId,
      moveNumber: parseInt(moveNumber || '0'),
      claim: (claim || '').trim(),
      reason: (reason || '').trim(),
      respondsTo: (respondsTo || '').trim(),
      author,
      submittedAt: new Date(),
      status: 'pending',
      votes: {
        upvotes: 0,
        downvotes: 0,
      },
    };
  }

  /**
   * Validates logical consistency of a move against puzzle constraints and prior moves
   */
  static validateLogicalConsistency(
    moveText: string,
    puzzle: Puzzle,
    puzzleState: PuzzleState
  ): LogicalConsistencyValidation {
    const contradictions: Contradiction[] = [];
    const warnings: string[] = [];

    const move = this.parseMove(moveText, puzzle.id, 'temp');
    if (!move) {
      return {
        isConsistent: false,
        contradictions: [
          {
            type: 'logical',
            description: 'Could not parse move for logical validation',
          },
        ],
        warnings,
      };
    }

    // Check if responds to valid reference
    if (move.respondsTo !== 'root') {
      const referencedMove = puzzleState.acceptedMoves.find(
        (m) =>
          m.id === move.respondsTo ||
          m.moveNumber.toString() === move.respondsTo ||
          m.claim.toLowerCase().includes(move.respondsTo.toLowerCase())
      );

      if (!referencedMove) {
        contradictions.push({
          type: 'logical',
          description: `Referenced move "${move.respondsTo}" not found in accepted moves`,
        });
      }
    }

    // Check against puzzle constraints
    const constraintViolations = this.checkConstraintViolations(move, puzzle.seed.constraints);
    contradictions.push(...constraintViolations);

    // Check for contradictions with accepted moves
    const moveContradictions = this.detectContradictions(move, puzzleState.acceptedMoves);
    contradictions.push(...moveContradictions);

    // Check for circular reasoning
    const circularReasoning = this.detectCircularReasoning(move, puzzleState.acceptedMoves);
    if (circularReasoning) {
      contradictions.push(circularReasoning);
    }

    // Generate warnings for potential issues
    if (move.claim.length > 300) {
      warnings.push('Very long claim - consider breaking into multiple moves');
    }

    if (move.reason.length < 50) {
      warnings.push('Short reasoning - consider providing more justification');
    }

    // Check for repetitive claims
    const similarClaims = puzzleState.acceptedMoves.filter(
      (acceptedMove) => this.calculateSimilarity(move.claim, acceptedMove.claim) > 0.7
    );

    if (similarClaims.length > 0) {
      warnings.push('Claim is very similar to existing accepted moves');
    }

    return {
      isConsistent: contradictions.length === 0,
      contradictions,
      warnings,
    };
  }

  /**
   * Checks if a move violates puzzle constraints
   */
  static checkConstraintViolations(move: Move, constraints: string[]): Contradiction[] {
    const violations: Contradiction[] = [];

    for (const constraint of constraints) {
      const violation = this.checkSingleConstraint(move, constraint);
      if (violation) {
        violations.push(violation);
      }
    }

    return violations;
  }

  /**
   * Detects contradictions between a new move and accepted moves
   */
  static detectContradictions(newMove: Move, acceptedMoves: Move[]): Contradiction[] {
    const contradictions: Contradiction[] = [];

    for (const acceptedMove of acceptedMoves) {
      const contradiction = this.findContradiction(newMove, acceptedMove);
      if (contradiction) {
        contradictions.push(contradiction);
      }
    }

    return contradictions;
  }

  /**
   * Detects circular reasoning in move chain
   */
  static detectCircularReasoning(newMove: Move, acceptedMoves: Move[]): Contradiction | null {
    const visited = new Set<string>();
    let currentMoveId = newMove.respondsTo;

    while (currentMoveId && currentMoveId !== 'root') {
      if (visited.has(currentMoveId)) {
        return {
          type: 'logical',
          description: 'Circular reasoning detected in move chain',
          conflictingMoveId: currentMoveId,
        };
      }

      visited.add(currentMoveId);

      const referencedMove = acceptedMoves.find((m) => m.id === currentMoveId);
      if (!referencedMove) {
        break;
      }

      currentMoveId = referencedMove.respondsTo;
    }

    return null;
  }

  /**
   * Checks a single constraint against a move
   */
  private static checkSingleConstraint(move: Move, constraint: string): Contradiction | null {
    const constraintLower = constraint.toLowerCase();
    const claimLower = move.claim.toLowerCase();
    const reasonLower = move.reason.toLowerCase();

    // Simple keyword-based constraint checking
    // Look for negation patterns that might violate constraints
    const negationWords = ['not', 'never', 'cannot', 'impossible', 'false', 'wrong'];
    const constraintKeywords = constraintLower.split(/\s+/).filter((word) => word.length > 3);

    for (const keyword of constraintKeywords) {
      // Check if move explicitly contradicts constraint
      const negationPattern = new RegExp(`(${negationWords.join('|')})\\s+.*${keyword}`, 'i');

      if (negationPattern.test(claimLower) || negationPattern.test(reasonLower)) {
        return {
          type: 'constraint_violation',
          description: `Move appears to violate constraint: "${constraint}"`,
          violatedConstraint: constraint,
        };
      }
    }

    return null;
  }

  /**
   * Finds contradiction between two moves
   */
  private static findContradiction(newMove: Move, acceptedMove: Move): Contradiction | null {
    const newClaim = newMove.claim.toLowerCase();
    const acceptedClaim = acceptedMove.claim.toLowerCase();

    // Look for direct contradictions using negation patterns
    const negationWords = ['not', 'never', 'cannot', 'impossible', 'false', 'wrong', 'opposite'];

    for (const negation of negationWords) {
      if (newClaim.includes(negation) && this.calculateSimilarity(newClaim, acceptedClaim) > 0.5) {
        return {
          type: 'logical',
          description: `Move contradicts accepted move: "${acceptedMove.claim}"`,
          conflictingMoveId: acceptedMove.id,
        };
      }
    }

    // Check for mutually exclusive claims
    const exclusivePatterns = [
      ['always', 'never'],
      ['all', 'none'],
      ['true', 'false'],
      ['possible', 'impossible'],
      ['can', 'cannot'],
    ];

    for (const pattern of exclusivePatterns) {
      const [positive, negative] = pattern;
      if (
        positive &&
        negative &&
        ((newClaim.includes(positive) && acceptedClaim.includes(negative)) ||
          (newClaim.includes(negative) && acceptedClaim.includes(positive)))
      ) {
        const cleanedNewClaim = newClaim.replace(new RegExp(positive + '|' + negative, 'g'), '');
        const cleanedAcceptedClaim = acceptedClaim.replace(
          new RegExp(positive + '|' + negative, 'g'),
          ''
        );

        const similarity = this.calculateSimilarity(cleanedNewClaim, cleanedAcceptedClaim);

        if (similarity > 0.6) {
          return {
            type: 'logical',
            description: `Move makes mutually exclusive claim with accepted move: "${acceptedMove.claim}"`,
            conflictingMoveId: acceptedMove.id,
          };
        }
      }
    }

    return null;
  }

  /**
   * Calculates similarity between two text strings
   */
  private static calculateSimilarity(text1: string, text2: string): number {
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
   * Generates a unique move ID
   */
  private static generateMoveId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `move_${timestamp}_${random}`;
  }
}
