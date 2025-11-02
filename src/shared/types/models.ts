/**
 * Core data models for the Collaborative Logic Puzzle game
 */

export interface Puzzle {
  id: string;
  postId: string;
  seed: {
    story: string;
    constraints: string[];
    winCondition: string;
  };
  config: {
    upvoteThreshold: number;
    timeWindow: number; // hours
    allowBranching: boolean;
  };
  status: 'active' | 'solved' | 'abandoned';
  createdAt: Date;
  solvedAt?: Date;
}

export interface Move {
  id: string;
  puzzleId: string;
  moveNumber: number;
  claim: string;
  reason: string;
  respondsTo: string; // 'root' or move ID
  author: string;
  submittedAt: Date;
  status: 'pending' | 'accepted' | 'rejected' | 'challenged';
  votes: {
    upvotes: number;
    downvotes: number;
  };
  branchId?: string;
}

export interface PuzzleState {
  puzzleId: string;
  acceptedMoves: Move[];
  branches: Branch[];
  currentLogicalState: string[];
  remainingGoals: string[];
  isSolved: boolean;
  solutionPath?: string[];
}

export interface Branch {
  id: string;
  puzzleId: string;
  parentMoveId: string;
  moves: Move[];
  isActive: boolean;
  mergedWith?: string; // branch ID if merged
}

export type PuzzleStatus = 'active' | 'solved' | 'abandoned';
export type MoveStatus = 'pending' | 'accepted' | 'rejected' | 'challenged';