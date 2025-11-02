/**
 * Core puzzle engine for the Collaborative Logic Puzzle game
 * Handles puzzle creation, validation, and state management
 */

import { Puzzle, PuzzleState, Move } from '../../shared/types/models.js';
import { CreatePuzzleRequest, PuzzleValidationResult } from '../../shared/types/api.js';
import { ValidationErrorCode, ValidationResult } from '../../shared/types/validation.js';
import { ApiError, ErrorLogger } from '../middleware/errorHandler.js';
import { OperationMonitor } from './operation-monitor.js';
import { ErrorRecoveryManager } from './error-recovery.js';

export class PuzzleEngine {
  /**
   * Creates a new puzzle with validation and monitoring
   */
  static createPuzzle(
    postId: string,
    request: CreatePuzzleRequest,
    redis?: any
  ): { puzzle: Puzzle | null; validation: PuzzleValidationResult } {
    const operationId = OperationMonitor.startOperation('puzzle_creation', { postId });

    try {
      ErrorLogger.info('Starting puzzle creation', { postId, request });

      const validation = this.validatePuzzleSeed(request);

      if (!validation.isValid) {
        ErrorLogger.warn('Puzzle validation failed', {
          postId,
          errors: validation.seedErrors.concat(validation.configErrors),
        });

        if (redis) {
          OperationMonitor.completeOperation(
            operationId,
            'puzzle_creation',
            false,
            redis,
            'VALIDATION_FAILED',
            'Puzzle seed validation failed'
          ).catch((err) => ErrorLogger.error('Failed to record operation', err));
        }

        return { puzzle: null, validation };
      }

      const puzzle: Puzzle = {
        id: this.generatePuzzleId(),
        postId,
        seed: {
          story: request.seed.story.trim(),
          constraints: request.seed.constraints.map((c) => c.trim()).filter((c) => c.length > 0),
          winCondition: request.seed.winCondition.trim(),
        },
        config: {
          upvoteThreshold: Math.max(1, request.config.upvoteThreshold),
          timeWindow: Math.max(1, request.config.timeWindow),
          allowBranching: request.config.allowBranching,
        },
        status: 'active',
        createdAt: new Date(),
      };

      ErrorLogger.info('Puzzle created successfully', {
        puzzleId: puzzle.id,
        postId,
      });

      if (redis) {
        OperationMonitor.completeOperation(
          operationId,
          'puzzle_creation',
          true,
          redis,
          undefined,
          undefined,
          { puzzleId: puzzle.id }
        ).catch((err) => ErrorLogger.error('Failed to record operation', err));
      }

      return { puzzle, validation };
    } catch (error) {
      ErrorLogger.error('Error during puzzle creation', error, { postId });

      if (redis) {
        OperationMonitor.recordFailure(
          operationId,
          'puzzle_creation',
          error instanceof Error ? error : new Error(String(error)),
          redis
        ).catch((err) => ErrorLogger.error('Failed to record operation failure', err));
      }

      throw error instanceof ApiError
        ? error
        : new ApiError('Failed to create puzzle', 500, 'PUZZLE_CREATION_ERROR', {
            originalError: error instanceof Error ? error.message : String(error),
          });
    }
  }

  /**
   * Validates puzzle state integrity and attempts recovery if needed
   */
  static async validateAndRecoverPuzzleState(
    puzzleId: string,
    redis: any
  ): Promise<{ isValid: boolean; recovered: boolean; errors: string[] }> {
    const operationId = OperationMonitor.startOperation('state_validation', { puzzleId });

    try {
      ErrorLogger.debug('Starting state integrity check', { puzzleId });

      // Check state integrity
      const integrityCheck = await ErrorRecoveryManager.checkStateIntegrity(puzzleId, redis);

      if (integrityCheck.isValid) {
        await OperationMonitor.completeOperation(operationId, 'state_validation', true, redis);
        return { isValid: true, recovered: false, errors: [] };
      }

      // Attempt automatic recovery for critical issues
      const criticalIssues = integrityCheck.issues.filter(
        (issue) => issue.severity === 'critical' || issue.severity === 'high'
      );

      if (criticalIssues.length > 0) {
        ErrorLogger.warn('Critical state issues detected, attempting recovery', {
          puzzleId,
          issueCount: criticalIssues.length,
        });

        const recoveryResult = await ErrorRecoveryManager.attemptAutoRecovery(
          puzzleId,
          criticalIssues,
          redis
        );

        await OperationMonitor.completeOperation(
          operationId,
          'state_validation',
          recoveryResult.success,
          redis,
          recoveryResult.success ? undefined : 'RECOVERY_FAILED',
          recoveryResult.success ? undefined : 'State recovery failed'
        );

        return {
          isValid: recoveryResult.success,
          recovered: recoveryResult.success,
          errors: recoveryResult.errors || [],
        };
      }

      // Non-critical issues - log but don't recover
      ErrorLogger.info('Non-critical state issues detected', {
        puzzleId,
        issues: integrityCheck.issues.map((i) => i.description),
      });

      await OperationMonitor.completeOperation(operationId, 'state_validation', true, redis);

      return {
        isValid: false,
        recovered: false,
        errors: integrityCheck.issues.map((i) => i.description),
      };
    } catch (error) {
      ErrorLogger.error('Error during state validation', error, { puzzleId });

      await OperationMonitor.recordFailure(
        operationId,
        'state_validation',
        error instanceof Error ? error : new Error(String(error)),
        redis
      );

      return {
        isValid: false,
        recovered: false,
        errors: ['Failed to validate state integrity'],
      };
    }
  }

  /**
   * Validates a puzzle seed for completeness and correctness
   */
  static validatePuzzleSeed(request: CreatePuzzleRequest): PuzzleValidationResult {
    const seedErrors: string[] = [];
    const configErrors: string[] = [];
    const warnings: string[] = [];

    // Validate seed components
    if (!request.seed.story || request.seed.story.trim().length === 0) {
      seedErrors.push('Story is required and cannot be empty');
    } else if (request.seed.story.trim().length < 50) {
      warnings.push('Story is quite short - consider adding more context');
    } else if (request.seed.story.trim().length > 2000) {
      seedErrors.push('Story is too long (maximum 2000 characters)');
    }

    if (!request.seed.constraints || request.seed.constraints.length === 0) {
      seedErrors.push('At least one constraint is required');
    } else {
      const validConstraints = request.seed.constraints.filter((c) => c && c.trim().length > 0);
      if (validConstraints.length === 0) {
        seedErrors.push('At least one non-empty constraint is required');
      } else if (validConstraints.length > 20) {
        seedErrors.push('Too many constraints (maximum 20)');
      }

      // Check for duplicate constraints
      const uniqueConstraints = new Set(validConstraints.map((c) => c.trim().toLowerCase()));
      if (uniqueConstraints.size < validConstraints.length) {
        warnings.push('Some constraints appear to be duplicates');
      }
    }

    if (!request.seed.winCondition || request.seed.winCondition.trim().length === 0) {
      seedErrors.push('Win condition is required and cannot be empty');
    } else if (request.seed.winCondition.trim().length < 10) {
      warnings.push('Win condition is quite short - consider being more specific');
    } else if (request.seed.winCondition.trim().length > 500) {
      seedErrors.push('Win condition is too long (maximum 500 characters)');
    }

    // Validate configuration
    if (!Number.isInteger(request.config.upvoteThreshold) || request.config.upvoteThreshold < 1) {
      configErrors.push('Upvote threshold must be a positive integer');
    } else if (request.config.upvoteThreshold > 100) {
      warnings.push('High upvote threshold may make puzzle progression very slow');
    }

    if (!Number.isInteger(request.config.timeWindow) || request.config.timeWindow < 1) {
      configErrors.push('Time window must be a positive integer (hours)');
    } else if (request.config.timeWindow > 168) {
      // 1 week
      warnings.push('Very long time window may reduce engagement');
    }

    if (typeof request.config.allowBranching !== 'boolean') {
      configErrors.push('Branching configuration must be a boolean value');
    }

    return {
      isValid: seedErrors.length === 0 && configErrors.length === 0,
      seedErrors,
      configErrors,
      warnings,
    };
  }

  /**
   * Initializes the puzzle state for a new puzzle
   */
  static initializePuzzleState(puzzle: Puzzle): PuzzleState {
    return {
      puzzleId: puzzle.id,
      acceptedMoves: [],
      branches: [],
      currentLogicalState: [],
      remainingGoals: [puzzle.seed.winCondition],
      isSolved: false,
    };
  }

  /**
   * Checks if a puzzle solution satisfies the win condition
   */
  static checkSolution(
    puzzle: Puzzle,
    solutionClaim: string,
    solutionPath: Move[]
  ): ValidationResult {
    if (!puzzle || !solutionClaim || !solutionPath) {
      return {
        isValid: false,
        errorCode: ValidationErrorCode.INVALID_REFERENCE,
        message: 'Invalid solution parameters',
      };
    }

    if (puzzle.status !== 'active') {
      return {
        isValid: false,
        errorCode: ValidationErrorCode.PUZZLE_INACTIVE,
        message: 'Puzzle is not active',
      };
    }

    // Basic validation - solution claim should reference the win condition
    const winCondition = puzzle.seed.winCondition.toLowerCase();
    const claim = solutionClaim.toLowerCase();

    // Simple keyword matching for now - can be enhanced with more sophisticated logic
    const winKeywords = this.extractKeywords(winCondition);
    const claimKeywords = this.extractKeywords(claim);

    const matchingKeywords = winKeywords.filter((keyword) =>
      claimKeywords.some(
        (claimKeyword) => claimKeyword.includes(keyword) || keyword.includes(claimKeyword)
      )
    );

    if (matchingKeywords.length === 0) {
      return {
        isValid: false,
        errorCode: ValidationErrorCode.LOGICAL_CONTRADICTION,
        message: 'Solution claim does not address the win condition',
        details: {
          winCondition: puzzle.seed.winCondition,
          solutionClaim,
          expectedKeywords: winKeywords,
        },
      };
    }

    // Validate solution path has logical progression
    if (solutionPath.length === 0) {
      return {
        isValid: false,
        errorCode: ValidationErrorCode.INVALID_REFERENCE,
        message: 'Solution path cannot be empty',
      };
    }

    return {
      isValid: true,
      message: 'Solution appears valid',
      details: {
        matchingKeywords,
        pathLength: solutionPath.length,
      },
    };
  }

  /**
   * Updates puzzle configuration
   */
  static updatePuzzleConfig(
    puzzle: Puzzle,
    configUpdate: Partial<Puzzle['config']>
  ): { updatedPuzzle: Puzzle | null; validation: ValidationResult } {
    if (puzzle.status === 'solved') {
      return {
        updatedPuzzle: null,
        validation: {
          isValid: false,
          errorCode: ValidationErrorCode.PUZZLE_ALREADY_SOLVED,
          message: 'Cannot update configuration of solved puzzle',
        },
      };
    }

    const newConfig = { ...puzzle.config, ...configUpdate };

    // Validate new configuration
    const mockRequest: CreatePuzzleRequest = {
      seed: puzzle.seed,
      config: newConfig,
    };

    const validation = this.validatePuzzleSeed(mockRequest);

    if (!validation.isValid) {
      return {
        updatedPuzzle: null,
        validation: {
          isValid: false,
          errorCode: ValidationErrorCode.INVALID_UPVOTE_THRESHOLD,
          message: 'Invalid configuration update',
          details: { configErrors: validation.configErrors },
        },
      };
    }

    const updatedPuzzle: Puzzle = {
      ...puzzle,
      config: newConfig,
    };

    return {
      updatedPuzzle,
      validation: {
        isValid: true,
        message: 'Configuration updated successfully',
      },
    };
  }

  /**
   * Generates a unique puzzle ID
   */
  private static generatePuzzleId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `puzzle_${timestamp}_${random}`;
  }

  /**
   * Validates a proposed solution for moderator review
   */
  static validateSolution(
    puzzle: Puzzle,
    solutionClaim: string,
    solutionPath: Move[]
  ): {
    isValid: boolean;
    satisfiesWinCondition: boolean;
    errors?: string[];
  } {
    const errors: string[] = [];

    if (!puzzle || !solutionClaim || !solutionPath) {
      errors.push('Invalid solution parameters');
      return { isValid: false, satisfiesWinCondition: false, errors };
    }

    if (puzzle.status !== 'active') {
      errors.push('Puzzle is not active');
      return { isValid: false, satisfiesWinCondition: false, errors };
    }

    // Validate solution path has logical progression
    if (solutionPath.length === 0) {
      errors.push('Solution path cannot be empty');
      return { isValid: false, satisfiesWinCondition: false, errors };
    }

    // Check if all moves in path are accepted
    const rejectedMoves = solutionPath.filter((move) => move.status !== 'accepted');
    if (rejectedMoves.length > 0) {
      errors.push(`Solution path contains ${rejectedMoves.length} non-accepted moves`);
    }

    // Check if moves form a logical chain
    let currentParent = 'root';
    for (const move of solutionPath) {
      if (move.respondsTo !== currentParent) {
        errors.push(
          `Move ${move.moveNumber} breaks logical chain (responds to ${move.respondsTo}, expected ${currentParent})`
        );
      }
      currentParent = move.id;
    }

    // Check if solution claim addresses the win condition
    const winCondition = puzzle.seed.winCondition.toLowerCase();
    const claim = solutionClaim.toLowerCase();

    const winKeywords = this.extractKeywords(winCondition);
    const claimKeywords = this.extractKeywords(claim);

    const matchingKeywords = winKeywords.filter((keyword) =>
      claimKeywords.some(
        (claimKeyword) => claimKeyword.includes(keyword) || keyword.includes(claimKeyword)
      )
    );

    const satisfiesWinCondition = matchingKeywords.length > 0;

    if (!satisfiesWinCondition) {
      errors.push('Solution claim does not address the win condition');
    }

    // Check if solution respects puzzle constraints
    const constraintViolations = this.checkConstraintViolations(
      puzzle.seed.constraints,
      solutionClaim,
      solutionPath
    );
    if (constraintViolations.length > 0) {
      errors.push(...constraintViolations);
    }

    return {
      isValid: errors.length === 0,
      satisfiesWinCondition,
      errors: errors.length > 0 ? errors : undefined,
    };
  }

  /**
   * Checks if a solution violates any puzzle constraints
   */
  private static checkConstraintViolations(
    constraints: string[],
    solutionClaim: string,
    solutionPath: Move[]
  ): string[] {
    const violations: string[] = [];

    // Basic constraint checking - can be enhanced with more sophisticated logic
    const solutionText = solutionClaim.toLowerCase();
    const pathText = solutionPath
      .map((move) => `${move.claim} ${move.reason}`)
      .join(' ')
      .toLowerCase();

    for (const constraint of constraints) {
      const constraintLower = constraint.toLowerCase();

      // Check for explicit violations (contains "not", "cannot", "must not", etc.)
      if (
        constraintLower.includes('not ') ||
        constraintLower.includes('cannot') ||
        constraintLower.includes('must not')
      ) {
        const forbiddenTerms = this.extractForbiddenTerms(constraintLower);

        for (const term of forbiddenTerms) {
          if (solutionText.includes(term) || pathText.includes(term)) {
            violations.push(`Solution violates constraint: ${constraint}`);
            break;
          }
        }
      }

      // Check for required elements (contains "must", "required", "only", etc.)
      if (
        constraintLower.includes('must ') ||
        constraintLower.includes('required') ||
        constraintLower.includes('only ')
      ) {
        const requiredTerms = this.extractRequiredTerms(constraintLower);

        for (const term of requiredTerms) {
          if (!solutionText.includes(term) && !pathText.includes(term)) {
            violations.push(`Solution may not satisfy constraint: ${constraint}`);
            break;
          }
        }
      }
    }

    return violations;
  }

  /**
   * Extracts forbidden terms from constraint text
   */
  private static extractForbiddenTerms(constraint: string): string[] {
    const terms: string[] = [];

    // Simple pattern matching for common constraint patterns
    const patterns = [/cannot\s+(\w+)/g, /must\s+not\s+(\w+)/g, /not\s+(\w+)/g];

    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(constraint)) !== null) {
        terms.push(match[1]);
      }
    }

    return terms;
  }

  /**
   * Extracts required terms from constraint text
   */
  private static extractRequiredTerms(constraint: string): string[] {
    const terms: string[] = [];

    // Simple pattern matching for common constraint patterns
    const patterns = [/must\s+(\w+)/g, /required\s+(\w+)/g, /only\s+(\w+)/g];

    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(constraint)) !== null) {
        terms.push(match[1]);
      }
    }

    return terms;
  }

  /**
   * Extracts keywords from text for solution matching
   */
  private static extractKeywords(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 3)
      .filter(
        (word) =>
          !['that', 'this', 'with', 'from', 'they', 'have', 'will', 'been', 'were'].includes(word)
      );
  }
}
