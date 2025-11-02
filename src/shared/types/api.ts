/**
 * API request and response types for the Collaborative Logic Puzzle game
 */

import { Puzzle, Move, PuzzleState, Branch } from './models.js';

// Base API Response
export interface ApiResponse<T = any> {
  status: 'success' | 'error';
  data?: T;
  error?: ErrorResponse;
}

export interface ErrorResponse {
  code: string;
  message: string;
  details?: {
    field?: string;
    expected?: string;
    received?: string;
    suggestions?: string[];
    [key: string]: any; // Allow additional properties
  };
}

// Puzzle Management API Types
export interface CreatePuzzleRequest {
  seed: {
    story: string;
    constraints: string[];
    winCondition: string;
  };
  config: {
    upvoteThreshold: number;
    timeWindow: number;
    allowBranching: boolean;
  };
}

export interface CreatePuzzleResponse extends ApiResponse<Puzzle> {}

export interface GetPuzzleResponse extends ApiResponse<Puzzle> {}

export interface UpdatePuzzleConfigRequest {
  config: Partial<Puzzle['config']>;
}

export interface UpdatePuzzleConfigResponse extends ApiResponse<Puzzle> {}

export interface GetAllPuzzlesRequest {
  status?: string;
  limit?: number;
  offset?: number;
}

export interface GetAllPuzzlesResponse
  extends ApiResponse<{
    puzzles: Puzzle[];
    total: number;
    hasMore: boolean;
  }> {}

export interface UpdatePuzzleStatusRequest {
  status: 'active' | 'solved' | 'abandoned';
}

export interface UpdatePuzzleStatusResponse extends ApiResponse<Puzzle> {}

// Move Operation API Types
export interface SubmitMoveRequest {
  puzzleId: string;
  claim: string;
  reason: string;
  respondsTo: string; // 'root' or move ID
  branchId?: string;
}

export interface SubmitMoveResponse extends ApiResponse<Move> {}

export interface ValidateMoveRequest {
  puzzleId: string;
  claim: string;
  reason: string;
  respondsTo: string;
}

export interface ValidateMoveResponse
  extends ApiResponse<{
    isValid: boolean;
    errors?: string[];
    warnings?: string[];
  }> {}

export interface ChallengeMoveRequest {
  moveId: string;
  reason: string;
  contradiction: string;
}

export interface ChallengeMoveResponse
  extends ApiResponse<{
    challengeId: string;
    status: 'submitted' | 'under_review';
  }> {}

export interface GetMovesResponse extends ApiResponse<Move[]> {}

// Game State API Types
export interface GetPuzzleStateResponse extends ApiResponse<PuzzleState> {}

export interface GetLogicalTreeResponse
  extends ApiResponse<{
    puzzle: Puzzle;
    tree: LogicalTreeNode[];
    branches: Branch[];
  }> {}

export interface LogicalTreeNode {
  moveId: string;
  move: Move;
  children: LogicalTreeNode[];
  depth: number;
  branchId?: string;
}

export interface ValidateSolutionRequest {
  puzzleId: string;
  solutionClaim: string;
  solutionPath: string[]; // array of move IDs
}

export interface ValidateSolutionResponse
  extends ApiResponse<{
    isValid: boolean;
    satisfiesWinCondition: boolean;
    completeSolutionPath: Move[];
    errors?: string[];
  }> {}

// Validation Schema Types
export interface MoveValidationResult {
  isValid: boolean;
  formatErrors: string[];
  logicErrors: string[];
  contradictions: string[];
  warnings: string[];
}

export interface PuzzleValidationResult {
  isValid: boolean;
  seedErrors: string[];
  configErrors: string[];
  warnings: string[];
}
