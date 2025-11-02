/**
 * Automatic error recovery system for state corruption and data integrity issues
 */

import { Puzzle, PuzzleState, Move, Branch } from '../../shared/types/models.js';
import { ValidationErrorCode } from '../../shared/types/validation.js';
import { ApiError, ErrorLogger } from '../middleware/errorHandler.js';
import { PuzzleStateManager } from './puzzle-state-manager.js';
import { MoveValidator } from './move-validator.js';

export interface RecoveryResult {
  success: boolean;
  recoveredData?: any;
  backupCreated?: boolean;
  errors?: string[];
  warnings?: string[];
}

export interface StateIntegrityCheck {
  isValid: boolean;
  issues: StateIntegrityIssue[];
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export interface StateIntegrityIssue {
  type: 'missing_data' | 'corrupted_data' | 'inconsistent_state' | 'orphaned_data';
  description: string;
  affectedResource: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  autoRecoverable: boolean;
  recoveryAction?: string;
}

/**
 * Error recovery and state integrity management system
 */
export class ErrorRecoveryManager {
  private static readonly BACKUP_PREFIX = 'backup:';
  private static readonly RECOVERY_LOG_PREFIX = 'recovery_log:';
  private static readonly MAX_RECOVERY_ATTEMPTS = 3;

  /**
   * Performs comprehensive state integrity check
   */
  /**
   * Helper function to update max severity
   */
  private static updateMaxSeverity(
    current: 'low' | 'medium' | 'high' | 'critical',
    newSeverity: 'low' | 'medium' | 'high' | 'critical'
  ): 'low' | 'medium' | 'high' | 'critical' {
    const severityOrder = { low: 0, medium: 1, high: 2, critical: 3 };
    return severityOrder[newSeverity] > severityOrder[current] ? newSeverity : current;
  }

  static async checkStateIntegrity(puzzleId: string, redis: any): Promise<StateIntegrityCheck> {
    const issues: StateIntegrityIssue[] = [];
    let maxSeverity: 'low' | 'medium' | 'high' | 'critical' = 'low';

    try {
      ErrorLogger.info('Starting state integrity check', { puzzleId });

      // Check puzzle existence and structure
      const puzzleKey = `puzzle:${puzzleId}`;
      const puzzleData = await redis.get(puzzleKey);

      if (!puzzleData) {
        issues.push({
          type: 'missing_data',
          description: 'Puzzle data not found',
          affectedResource: puzzleKey,
          severity: 'critical',
          autoRecoverable: false,
        });
        maxSeverity = this.updateMaxSeverity(maxSeverity, 'critical');
      } else {
        try {
          const puzzle: Puzzle = JSON.parse(puzzleData);

          // Validate puzzle structure
          if (!puzzle.id || !puzzle.postId || !puzzle.seed) {
            issues.push({
              type: 'corrupted_data',
              description: 'Puzzle data structure is incomplete',
              affectedResource: puzzleKey,
              severity: 'high',
              autoRecoverable: true,
              recoveryAction: 'restore_from_backup',
            });
            maxSeverity = this.updateMaxSeverity(maxSeverity, 'high');
          }
        } catch (parseError) {
          issues.push({
            type: 'corrupted_data',
            description: 'Puzzle data is not valid JSON',
            affectedResource: puzzleKey,
            severity: 'critical',
            autoRecoverable: true,
            recoveryAction: 'restore_from_backup',
          });
          maxSeverity = this.updateMaxSeverity(maxSeverity, 'critical');
        }
      }

      // Check puzzle state consistency
      const stateKey = `puzzle_state:${puzzleId}`;
      const stateData = await redis.get(stateKey);

      if (puzzleData && !stateData) {
        issues.push({
          type: 'missing_data',
          description: 'Puzzle state not found but puzzle exists',
          affectedResource: stateKey,
          severity: 'high',
          autoRecoverable: true,
          recoveryAction: 'initialize_state',
        });
        maxSeverity = this.updateMaxSeverity(maxSeverity, 'high');
      }

      // Check moves consistency
      const movesKey = `puzzle_moves:${puzzleId}`;
      const movesData = await redis.get(movesKey);

      if (movesData) {
        try {
          const moves: Move[] = JSON.parse(movesData);

          // Check for orphaned moves (moves referencing non-existent moves)
          const moveIds = new Set(moves.map((m) => m.id));
          const orphanedMoves = moves.filter(
            (move) => move.respondsTo !== 'root' && !moveIds.has(move.respondsTo)
          );

          if (orphanedMoves.length > 0) {
            issues.push({
              type: 'orphaned_data',
              description: `Found ${orphanedMoves.length} orphaned moves`,
              affectedResource: movesKey,
              severity: 'medium',
              autoRecoverable: true,
              recoveryAction: 'fix_move_references',
            });
            maxSeverity = this.updateMaxSeverity(maxSeverity, 'medium');
          }

          // Check for duplicate move numbers
          const moveNumbers = moves.map((m) => m.moveNumber);
          const duplicates = moveNumbers.filter((num, index) => moveNumbers.indexOf(num) !== index);

          if (duplicates.length > 0) {
            issues.push({
              type: 'inconsistent_state',
              description: `Found duplicate move numbers: ${duplicates.join(', ')}`,
              affectedResource: movesKey,
              severity: 'medium',
              autoRecoverable: true,
              recoveryAction: 'renumber_moves',
            });
          }
        } catch (parseError) {
          issues.push({
            type: 'corrupted_data',
            description: 'Moves data is not valid JSON',
            affectedResource: movesKey,
            severity: 'high',
            autoRecoverable: true,
            recoveryAction: 'restore_from_backup',
          });
          maxSeverity = this.updateMaxSeverity(maxSeverity, 'high');
        }
      }

      // Check branches consistency
      const branchesKey = `puzzle_branches:${puzzleId}`;
      const branchesData = await redis.get(branchesKey);

      if (branchesData) {
        try {
          const branches: Branch[] = JSON.parse(branchesData);

          // Check for branches referencing non-existent moves
          if (movesData) {
            const moves: Move[] = JSON.parse(movesData);
            const moveIds = new Set(moves.map((m) => m.id));

            const invalidBranches = branches.filter((branch) => !moveIds.has(branch.parentMoveId));

            if (invalidBranches.length > 0) {
              issues.push({
                type: 'orphaned_data',
                description: `Found ${invalidBranches.length} branches with invalid parent moves`,
                affectedResource: branchesKey,
                severity: 'medium',
                autoRecoverable: true,
                recoveryAction: 'clean_invalid_branches',
              });
            }
          }
        } catch (parseError) {
          issues.push({
            type: 'corrupted_data',
            description: 'Branches data is not valid JSON',
            affectedResource: branchesKey,
            severity: 'medium',
            autoRecoverable: true,
            recoveryAction: 'restore_from_backup',
          });
        }
      }

      ErrorLogger.info('State integrity check completed', {
        puzzleId,
        issuesFound: issues.length,
        severity: maxSeverity,
      });

      return {
        isValid: issues.length === 0,
        issues,
        severity: maxSeverity,
      };
    } catch (error) {
      const errorInstance = error instanceof Error ? error : new Error(String(error));
      ErrorLogger.error('Error during state integrity check', errorInstance, { puzzleId });

      return {
        isValid: false,
        issues: [
          {
            type: 'corrupted_data',
            description: 'Failed to perform integrity check',
            affectedResource: 'system',
            severity: 'critical',
            autoRecoverable: false,
          },
        ],
        severity: 'critical',
      };
    }
  }

  /**
   * Creates a backup of puzzle data before attempting recovery
   */
  static async createBackup(
    puzzleId: string,
    redis: any,
    reason: string = 'pre_recovery'
  ): Promise<boolean> {
    try {
      const timestamp = Date.now();
      const backupKey = `${this.BACKUP_PREFIX}${puzzleId}:${timestamp}`;

      // Collect all puzzle-related data
      const puzzleData = await redis.get(`puzzle:${puzzleId}`);
      const stateData = await redis.get(`puzzle_state:${puzzleId}`);
      const movesData = await redis.get(`puzzle_moves:${puzzleId}`);
      const branchesData = await redis.get(`puzzle_branches:${puzzleId}`);

      const backupData = {
        timestamp,
        reason,
        puzzleId,
        data: {
          puzzle: puzzleData,
          state: stateData,
          moves: movesData,
          branches: branchesData,
        },
      };

      await redis.set(backupKey, JSON.stringify(backupData));

      // Set expiration for backup (30 days)
      await redis.expire(backupKey, 30 * 24 * 60 * 60);

      ErrorLogger.info('Backup created successfully', {
        puzzleId,
        backupKey,
        reason,
      });

      return true;
    } catch (error) {
      const errorInstance = error instanceof Error ? error : new Error(String(error));
      ErrorLogger.error('Failed to create backup', errorInstance, { puzzleId, reason });
      return false;
    }
  }

  /**
   * Attempts automatic recovery for detected issues
   */
  static async attemptAutoRecovery(
    puzzleId: string,
    issues: StateIntegrityIssue[],
    redis: any
  ): Promise<RecoveryResult> {
    const errors: string[] = [];
    const warnings: string[] = [];
    let recoveredData: any = {};
    let backupCreated = false;

    try {
      ErrorLogger.info('Starting automatic recovery', {
        puzzleId,
        issueCount: issues.length,
      });

      // Create backup before attempting recovery
      backupCreated = await this.createBackup(puzzleId, redis, 'auto_recovery');

      if (!backupCreated) {
        warnings.push('Failed to create backup before recovery');
      }

      // Process each recoverable issue
      for (const issue of issues.filter((i) => i.autoRecoverable)) {
        try {
          switch (issue.recoveryAction) {
            case 'restore_from_backup':
              const restored = await this.restoreFromBackup(puzzleId, redis);
              if (restored.success) {
                recoveredData[issue.affectedResource] = restored.recoveredData;
              } else {
                errors.push(
                  `Failed to restore ${issue.affectedResource}: ${restored.errors?.join(', ')}`
                );
              }
              break;

            case 'initialize_state':
              const initialized = await this.initializeMissingState(puzzleId, redis);
              if (initialized.success) {
                recoveredData.state = initialized.recoveredData;
              } else {
                errors.push(`Failed to initialize state: ${initialized.errors?.join(', ')}`);
              }
              break;

            case 'fix_move_references':
              const fixed = await this.fixMoveReferences(puzzleId, redis);
              if (fixed.success) {
                recoveredData.moves = fixed.recoveredData;
              } else {
                errors.push(`Failed to fix move references: ${fixed.errors?.join(', ')}`);
              }
              break;

            case 'renumber_moves':
              const renumbered = await this.renumberMoves(puzzleId, redis);
              if (renumbered.success) {
                recoveredData.moves = renumbered.recoveredData;
              } else {
                errors.push(`Failed to renumber moves: ${renumbered.errors?.join(', ')}`);
              }
              break;

            case 'clean_invalid_branches':
              const cleaned = await this.cleanInvalidBranches(puzzleId, redis);
              if (cleaned.success) {
                recoveredData.branches = cleaned.recoveredData;
              } else {
                errors.push(`Failed to clean branches: ${cleaned.errors?.join(', ')}`);
              }
              break;

            default:
              warnings.push(`Unknown recovery action: ${issue.recoveryAction}`);
          }
        } catch (error) {
          const errorInstance = error instanceof Error ? error : new Error(String(error));
          ErrorLogger.error('Error during recovery action', errorInstance, {
            puzzleId,
            action: issue.recoveryAction,
          });
          errors.push(`Recovery action failed: ${issue.recoveryAction}`);
        }
      }

      // Log recovery completion
      const logKey = `${this.RECOVERY_LOG_PREFIX}${puzzleId}:${Date.now()}`;
      const logEntry = {
        timestamp: new Date().toISOString(),
        puzzleId,
        issuesProcessed: issues.length,
        errorsCount: errors.length,
        warningsCount: warnings.length,
        backupCreated,
        recoveredData: Object.keys(recoveredData),
      };

      await redis.set(logKey, JSON.stringify(logEntry));
      await redis.expire(logKey, 7 * 24 * 60 * 60); // 7 days

      ErrorLogger.info('Automatic recovery completed', logEntry);

      return {
        success: errors.length === 0,
        recoveredData,
        backupCreated,
        errors,
        warnings,
      };
    } catch (error) {
      const errorInstance = error instanceof Error ? error : new Error(String(error));
      ErrorLogger.error('Critical error during recovery', errorInstance, { puzzleId });

      return {
        success: false,
        backupCreated,
        errors: [
          'Critical recovery failure',
          error instanceof Error ? error.message : 'Unknown error',
        ],
        warnings,
      };
    }
  }

  /**
   * Restores data from the most recent backup
   */
  private static async restoreFromBackup(puzzleId: string, redis: any): Promise<RecoveryResult> {
    try {
      // Find most recent backup
      const backupPattern = `${this.BACKUP_PREFIX}${puzzleId}:*`;
      const backupKeys = await redis.keys(backupPattern);

      if (backupKeys.length === 0) {
        return {
          success: false,
          errors: ['No backups found for puzzle'],
        };
      }

      // Sort by timestamp (newest first)
      const sortedKeys = backupKeys.sort((a: string, b: string) => {
        const timestampA = parseInt(a.split(':').pop() || '0');
        const timestampB = parseInt(b.split(':').pop() || '0');
        return timestampB - timestampA;
      });

      const latestBackupKey = sortedKeys[0];
      const backupData = JSON.parse(await redis.get(latestBackupKey));

      // Restore data
      if (backupData.data.puzzle) {
        await redis.set(`puzzle:${puzzleId}`, backupData.data.puzzle);
      }
      if (backupData.data.state) {
        await redis.set(`puzzle_state:${puzzleId}`, backupData.data.state);
      }
      if (backupData.data.moves) {
        await redis.set(`puzzle_moves:${puzzleId}`, backupData.data.moves);
      }
      if (backupData.data.branches) {
        await redis.set(`puzzle_branches:${puzzleId}`, backupData.data.branches);
      }

      return {
        success: true,
        recoveredData: backupData.data,
      };
    } catch (error) {
      return {
        success: false,
        errors: [error instanceof Error ? error.message : 'Unknown restore error'],
      };
    }
  }

  /**
   * Initializes missing puzzle state
   */
  private static async initializeMissingState(
    puzzleId: string,
    redis: any
  ): Promise<RecoveryResult> {
    try {
      const puzzleData = await redis.get(`puzzle:${puzzleId}`);
      if (!puzzleData) {
        return {
          success: false,
          errors: ['Cannot initialize state without puzzle data'],
        };
      }

      const puzzle: Puzzle = JSON.parse(puzzleData);
      const initialState: PuzzleState = {
        puzzleId,
        acceptedMoves: [],
        branches: [],
        currentLogicalState: [],
        remainingGoals: [puzzle.seed.winCondition],
        isSolved: false,
      };

      await redis.set(`puzzle_state:${puzzleId}`, JSON.stringify(initialState));

      return {
        success: true,
        recoveredData: initialState,
      };
    } catch (error) {
      return {
        success: false,
        errors: [error instanceof Error ? error.message : 'Unknown initialization error'],
      };
    }
  }

  /**
   * Fixes orphaned move references
   */
  private static async fixMoveReferences(puzzleId: string, redis: any): Promise<RecoveryResult> {
    try {
      const movesData = await redis.get(`puzzle_moves:${puzzleId}`);
      if (!movesData) {
        return {
          success: false,
          errors: ['No moves data found'],
        };
      }

      const moves: Move[] = JSON.parse(movesData);
      const moveIds = new Set(moves.map((m) => m.id));

      // Fix orphaned references by pointing them to root
      const fixedMoves = moves.map((move) => {
        if (move.respondsTo !== 'root' && !moveIds.has(move.respondsTo)) {
          return { ...move, respondsTo: 'root' };
        }
        return move;
      });

      await redis.set(`puzzle_moves:${puzzleId}`, JSON.stringify(fixedMoves));

      return {
        success: true,
        recoveredData: fixedMoves,
      };
    } catch (error) {
      return {
        success: false,
        errors: [error instanceof Error ? error.message : 'Unknown reference fix error'],
      };
    }
  }

  /**
   * Renumbers moves to fix duplicates
   */
  private static async renumberMoves(puzzleId: string, redis: any): Promise<RecoveryResult> {
    try {
      const movesData = await redis.get(`puzzle_moves:${puzzleId}`);
      if (!movesData) {
        return {
          success: false,
          errors: ['No moves data found'],
        };
      }

      const moves: Move[] = JSON.parse(movesData);

      // Sort by submission time and renumber
      const sortedMoves = moves.sort(
        (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()
      );

      const renumberedMoves = sortedMoves.map((move, index) => ({
        ...move,
        moveNumber: index + 1,
      }));

      await redis.set(`puzzle_moves:${puzzleId}`, JSON.stringify(renumberedMoves));

      return {
        success: true,
        recoveredData: renumberedMoves,
      };
    } catch (error) {
      return {
        success: false,
        errors: [error instanceof Error ? error.message : 'Unknown renumbering error'],
      };
    }
  }

  /**
   * Cleans invalid branches
   */
  private static async cleanInvalidBranches(puzzleId: string, redis: any): Promise<RecoveryResult> {
    try {
      const branchesData = await redis.get(`puzzle_branches:${puzzleId}`);
      const movesData = await redis.get(`puzzle_moves:${puzzleId}`);

      if (!branchesData || !movesData) {
        return {
          success: false,
          errors: ['Missing branches or moves data'],
        };
      }

      const branches: Branch[] = JSON.parse(branchesData);
      const moves: Move[] = JSON.parse(movesData);
      const moveIds = new Set(moves.map((m) => m.id));

      // Filter out branches with invalid parent moves
      const validBranches = branches.filter((branch) => moveIds.has(branch.parentMoveId));

      await redis.set(`puzzle_branches:${puzzleId}`, JSON.stringify(validBranches));

      return {
        success: true,
        recoveredData: validBranches,
      };
    } catch (error) {
      return {
        success: false,
        errors: [error instanceof Error ? error.message : 'Unknown branch cleaning error'],
      };
    }
  }
}
