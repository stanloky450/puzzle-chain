/**
 * Constants for the Collaborative Logic Puzzle game
 */

// Move Format Constants
export const MOVE_FORMAT_REGEX =
  /^Move\s+(\d+)\s*—\s*(.+?)\s*—\s*Reason:\s*(.+?)\s*—\s*Responds\s+to:\s*(.+)$/i;

export const MOVE_FORMAT_TEMPLATE =
  'Move # — [Claim] — Reason: [justification] — Responds to: [prior move or root]';

// Default Configuration Values
export const DEFAULT_PUZZLE_CONFIG = {
  upvoteThreshold: 10,
  timeWindow: 48, // hours
  allowBranching: true,
} as const;

// Validation Limits
export const VALIDATION_LIMITS = {
  MAX_STORY_LENGTH: 2000,
  MIN_STORY_LENGTH: 50,
  MAX_CONSTRAINTS: 20,
  MIN_CONSTRAINTS: 1,
  MAX_CLAIM_LENGTH: 500,
  MIN_CLAIM_LENGTH: 10,
  MAX_REASON_LENGTH: 1000,
  MIN_REASON_LENGTH: 20,
  MAX_MOVES_PER_PUZZLE: 1000,
  MAX_BRANCHES_PER_PUZZLE: 50,
} as const;

// API Endpoints
export const API_ENDPOINTS = {
  // Puzzle Management
  CREATE_PUZZLE: '/api/puzzle/create',
  GET_PUZZLE: '/api/puzzle/:id',
  GET_ALL_PUZZLES: '/api/puzzle/list',
  UPDATE_PUZZLE_CONFIG: '/api/puzzle/:id/config',
  UPDATE_PUZZLE_STATUS: '/api/puzzle/:id/status',
  VALIDATE_PUZZLE_SOLUTION: '/api/puzzle/:id/validate-solution',

  // Move Operations
  SUBMIT_MOVE: '/api/move/submit',
  VALIDATE_MOVE: '/api/move/:id/validate',
  CHALLENGE_MOVE: '/api/move/:id/challenge',
  GET_MOVES: '/api/moves/:puzzleId',

  // Game State
  GET_PUZZLE_STATE: '/api/state/:puzzleId',
  GET_LOGICAL_TREE: '/api/tree/:puzzleId',
  VALIDATE_SOLUTION: '/api/solution/:puzzleId/validate',
} as const;

// Error Messages
export const ERROR_MESSAGES = {
  INVALID_MOVE_FORMAT:
    'Move must follow the format: "Move # — [Claim] — Reason: [justification] — Responds to: [prior move or root]"',
  MISSING_CLAIM: 'Move must include a clear claim',
  MISSING_REASON: 'Move must include a justification for the claim',
  MISSING_RESPONDS_TO: 'Move must specify which prior move it responds to',
  LOGICAL_CONTRADICTION: 'This move contradicts previously accepted logic',
  CONSTRAINT_VIOLATION: 'This move violates one or more puzzle constraints',
  PUZZLE_NOT_FOUND: 'The specified puzzle could not be found',
  PUZZLE_ALREADY_SOLVED: 'This puzzle has already been solved',
  UNAUTHORIZED_ACTION: 'You do not have permission to perform this action',
  RATE_LIMIT_EXCEEDED: 'Too many requests. Please wait before submitting another move',
} as const;

// Success Messages
export const SUCCESS_MESSAGES = {
  PUZZLE_CREATED: 'Puzzle created successfully',
  MOVE_SUBMITTED: 'Move submitted successfully',
  MOVE_ACCEPTED: 'Move has been accepted by the community',
  PUZZLE_SOLVED: 'Congratulations! The puzzle has been solved',
  CHALLENGE_SUBMITTED: 'Challenge submitted for review',
} as const;
