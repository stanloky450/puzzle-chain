/**
 * Validation schemas and error types for the Collaborative Logic Puzzle game
 */

// Move Format Validation
export interface MoveFormatValidation {
  hasValidStructure: boolean;
  hasClaim: boolean;
  hasReason: boolean;
  hasRespondsTo: boolean;
  errors: string[];
}

// Logical Consistency Validation
export interface LogicalConsistencyValidation {
  isConsistent: boolean;
  contradictions: Contradiction[];
  warnings: string[];
}

export interface Contradiction {
  type: 'logical' | 'factual' | 'constraint_violation';
  description: string;
  conflictingMoveId?: string;
  violatedConstraint?: string;
}

// Puzzle Seed Validation
export interface PuzzleSeedValidation {
  hasStory: boolean;
  hasConstraints: boolean;
  hasWinCondition: boolean;
  storyLength: number;
  constraintCount: number;
  errors: string[];
  warnings: string[];
}

// Configuration Validation
export interface ConfigValidation {
  validUpvoteThreshold: boolean;
  validTimeWindow: boolean;
  validBranchingConfig: boolean;
  errors: string[];
}

// Error Codes
export enum ValidationErrorCode {
  // Move Format Errors
  INVALID_MOVE_FORMAT = 'INVALID_MOVE_FORMAT',
  MISSING_CLAIM = 'MISSING_CLAIM',
  MISSING_REASON = 'MISSING_REASON',
  MISSING_RESPONDS_TO = 'MISSING_RESPONDS_TO',
  INVALID_MOVE_NUMBER = 'INVALID_MOVE_NUMBER',
  
  // Logic Errors
  LOGICAL_CONTRADICTION = 'LOGICAL_CONTRADICTION',
  CONSTRAINT_VIOLATION = 'CONSTRAINT_VIOLATION',
  INVALID_REFERENCE = 'INVALID_REFERENCE',
  CIRCULAR_REFERENCE = 'CIRCULAR_REFERENCE',
  
  // Puzzle Errors
  INCOMPLETE_PUZZLE_SEED = 'INCOMPLETE_PUZZLE_SEED',
  INVALID_CONSTRAINTS = 'INVALID_CONSTRAINTS',
  INVALID_WIN_CONDITION = 'INVALID_WIN_CONDITION',
  
  // Configuration Errors
  INVALID_UPVOTE_THRESHOLD = 'INVALID_UPVOTE_THRESHOLD',
  INVALID_TIME_WINDOW = 'INVALID_TIME_WINDOW',
  
  // State Errors
  PUZZLE_NOT_FOUND = 'PUZZLE_NOT_FOUND',
  MOVE_NOT_FOUND = 'MOVE_NOT_FOUND',
  PUZZLE_ALREADY_SOLVED = 'PUZZLE_ALREADY_SOLVED',
  PUZZLE_INACTIVE = 'PUZZLE_INACTIVE',
  
  // Permission Errors
  UNAUTHORIZED_ACTION = 'UNAUTHORIZED_ACTION',
  MODERATOR_REQUIRED = 'MODERATOR_REQUIRED',
  
  // Rate Limiting
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  TOO_MANY_MOVES = 'TOO_MANY_MOVES'
}

// Validation Result Types
export interface ValidationResult {
  isValid: boolean;
  errorCode?: ValidationErrorCode;
  message: string;
  details?: Record<string, any>;
}

export interface BatchValidationResult {
  overallValid: boolean;
  results: ValidationResult[];
  criticalErrors: ValidationResult[];
  warnings: ValidationResult[];
}