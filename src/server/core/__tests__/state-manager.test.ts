/**
 * Unit tests for StateManager
 * Tests state management operations, move acceptance logic, and branching
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { StateManager } from '../state-manager.js';
import { Puzzle, PuzzleState, Move, Branch } from '../../../shared/types/models.js';
import { ValidationErrorCode } from '../../../shared/types/validation.js';

// Mock Redis
const mockRedis = {
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  exists: vi.fn()
};

// Mock PuzzleStateManager
vi.mock('../puzzle-state-manager.js', () => ({
  PuzzleStateManager: {
    getPuzzleState: vi.fn(),
    savePuzzleState: vi.fn(),
    addAcceptedMove: vi.fn(),
    createBranch: vi.fn()
  }
}));

// Mock MoveValidator
vi.mock('../move-validator.js', () => ({
  MoveValidator: {
    validateMove: vi.fn()
  }
}));

import { PuzzleStateManager } from '../puzzle-state-manager.js';
import { MoveValidator } from '../move-validator.js';

describe('StateManager', () => {
  let validPuzzle: Puzzle;
  let validPuzzleState: PuzzleState;
  let validMove: Move;

  beforeEach(() => {
    vi.clearAllMocks();

    validPuzzle = {
      id: 'puzzle_test_123',
      postId: 'post_123',
      seed: {
        story: 'A mysterious locked room contains three boxes.',
        constraints: [
          'The key box is not adjacent to the trap box',
          'The empty box is between the key and trap boxes'
        ],
        winCondition: 'Identify which box contains the key'
      },
      config: {
        upvoteThreshold: 5,
        timeWindow: 24,
        allowBranching: true
      },
      status: 'active',
      createdAt: new Date()
    };

    validPuzzleState = {
      puzzleId: validPuzzle.id,
      acceptedMoves: [],
      branches: [],
      currentLogicalState: [],
      remainingGoals: ['Identify which box contains the key'],
      isSolved: false
    };

    validMove = {
      id: 'move_test_123',
      puzzleId: validPuzzle.id,
      moveNumber: 1,
      claim: 'The middle box is empty',
      reason: 'Based on the constraint that the empty box is between the key and trap boxes',
      respondsTo: 'root',
      author: 'user1',
      submittedAt: new Date(Date.now() - 25 * 60 * 60 * 1000), // 25 hours ago
      status: 'pending',
      votes: { upvotes: 6, downvotes: 1 } // Net 5 votes, meets threshold
    };
  });

  describe('processMoveForAcceptance', () => {
    it('should accept move that meets voting threshold and time window', async () => {
      // Mock successful state retrieval
      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: validPuzzleState,
        validation: { isValid: true, message: 'State retrieved' }
      });

      // Mock successful move validation
      vi.mocked(MoveValidator.validateMove).mockReturnValue({
        isValid: true,
        formatErrors: [],
        logicErrors: [],
        contradictions: [],
        warnings: []
      });

      // Mock successful state update
      const updatedState = { ...validPuzzleState, acceptedMoves: [{ ...validMove, status: 'accepted' }] };
      vi.mocked(PuzzleStateManager.addAcceptedMove).mockResolvedValue({
        updatedState,
        validation: { isValid: true, message: 'Move added' }
      });

      const result = await StateManager.processMoveForAcceptance(validMove, validPuzzle, mockRedis);

      expect(result.accepted).toBe(true);
      expect(result.updatedState).toBeDefined();
      expect(result.validation.isValid).toBe(true);
      expect(result.validation.message).toBe('Move accepted successfully');
    });

    it('should reject move that does not meet voting threshold', async () => {
      const lowVoteMove = { ...validMove, votes: { upvotes: 3, downvotes: 0 } }; // Net 3, below threshold of 5

      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: validPuzzleState,
        validation: { isValid: true, message: 'State retrieved' }
      });

      const result = await StateManager.processMoveForAcceptance(lowVoteMove, validPuzzle, mockRedis);

      expect(result.accepted).toBe(false);
      expect(result.validation.isValid).toBe(true);
      expect(result.validation.message).toBe('Move needs 2 more net votes for acceptance');
    });

    it('should reject move that has not waited long enough', async () => {
      const recentMove = { ...validMove, submittedAt: new Date(Date.now() - 12 * 60 * 60 * 1000) }; // 12 hours ago

      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: validPuzzleState,
        validation: { isValid: true, message: 'State retrieved' }
      });

      const result = await StateManager.processMoveForAcceptance(recentMove, validPuzzle, mockRedis);

      expect(result.accepted).toBe(false);
      expect(result.validation.isValid).toBe(true);
      expect(result.validation.message).toContain('Move must wait');
      expect(result.validation.message).toContain('more hours before acceptance');
    });

    it('should reject move for inactive puzzle', async () => {
      const inactivePuzzle = { ...validPuzzle, status: 'solved' as const };

      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: validPuzzleState,
        validation: { isValid: true, message: 'State retrieved' }
      });

      const result = await StateManager.processMoveForAcceptance(validMove, inactivePuzzle, mockRedis);

      expect(result.accepted).toBe(false);
      expect(result.validation.isValid).toBe(false);
      expect(result.validation.errorCode).toBe(ValidationErrorCode.PUZZLE_INACTIVE);
      expect(result.validation.message).toBe('Puzzle is not active');
    });

    it('should reject move that fails validation check', async () => {
      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: validPuzzleState,
        validation: { isValid: true, message: 'State retrieved' }
      });

      vi.mocked(MoveValidator.validateMove).mockReturnValue({
        isValid: false,
        formatErrors: ['Format error'],
        logicErrors: ['Logic error'],
        contradictions: ['Contradiction'],
        warnings: []
      });

      const result = await StateManager.processMoveForAcceptance(validMove, validPuzzle, mockRedis);

      expect(result.accepted).toBe(false);
      expect(result.validation.isValid).toBe(false);
      expect(result.validation.errorCode).toBe(ValidationErrorCode.LOGICAL_CONTRADICTION);
      expect(result.validation.message).toBe('Move failed validation check');
    });

    it('should handle state retrieval failure', async () => {
      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: null,
        validation: { isValid: false, message: 'State not found' }
      });

      const result = await StateManager.processMoveForAcceptance(validMove, validPuzzle, mockRedis);

      expect(result.accepted).toBe(false);
      expect(result.validation.isValid).toBe(false);
      expect(result.validation.message).toBe('State not found');
    });

    it('should handle errors gracefully', async () => {
      vi.mocked(PuzzleStateManager.getPuzzleState).mockRejectedValue(new Error('Redis error'));

      const result = await StateManager.processMoveForAcceptance(validMove, validPuzzle, mockRedis);

      expect(result.accepted).toBe(false);
      expect(result.validation.isValid).toBe(false);
      expect(result.validation.errorCode).toBe(ValidationErrorCode.PUZZLE_NOT_FOUND);
      expect(result.validation.message).toBe('Failed to process move for acceptance');
    });
  });

  describe('createAlternativeBranch', () => {
    let originalMove: Move;
    let alternativeMove: Move;

    beforeEach(() => {
      originalMove = {
        id: 'original_move',
        puzzleId: validPuzzle.id,
        moveNumber: 2,
        claim: 'The left box contains the key',
        reason: 'Original reasoning',
        respondsTo: 'move_1',
        author: 'user1',
        submittedAt: new Date(),
        status: 'accepted',
        votes: { upvotes: 10, downvotes: 0 }
      };

      alternativeMove = {
        id: 'alternative_move',
        puzzleId: validPuzzle.id,
        moveNumber: 2,
        claim: 'The right box contains the key',
        reason: 'Alternative reasoning',
        respondsTo: 'move_1',
        author: 'user2',
        submittedAt: new Date(),
        status: 'pending',
        votes: { upvotes: 3, downvotes: 0 }
      };
    });

    it('should create alternative branch successfully', async () => {
      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: validPuzzleState,
        validation: { isValid: true, message: 'State retrieved' }
      });

      const newBranch: Branch = {
        id: 'branch_123',
        puzzleId: validPuzzle.id,
        parentMoveId: 'move_1',
        moves: [],
        isActive: true
      };

      vi.mocked(PuzzleStateManager.createBranch).mockResolvedValue({
        branch: newBranch,
        validation: { isValid: true, message: 'Branch created' }
      });

      vi.mocked(PuzzleStateManager.savePuzzleState).mockResolvedValue({
        isValid: true,
        message: 'State saved'
      });

      const result = await StateManager.createAlternativeBranch(
        originalMove,
        alternativeMove,
        validPuzzle,
        mockRedis
      );

      expect(result.branch).toBeDefined();
      expect(result.branch!.moves).toHaveLength(1);
      expect(result.branch!.moves[0].branchId).toBe('branch_123');
      expect(result.validation.isValid).toBe(true);
    });

    it('should reject branching when not allowed', async () => {
      const noBranchingPuzzle = { ...validPuzzle, config: { ...validPuzzle.config, allowBranching: false } };

      const result = await StateManager.createAlternativeBranch(
        originalMove,
        alternativeMove,
        noBranchingPuzzle,
        mockRedis
      );

      expect(result.branch).toBeNull();
      expect(result.validation.isValid).toBe(false);
      expect(result.validation.errorCode).toBe(ValidationErrorCode.UNAUTHORIZED_ACTION);
      expect(result.validation.message).toBe('Branching is not allowed for this puzzle');
    });

    it('should reject moves that respond to different parents', async () => {
      const differentParentMove = { ...alternativeMove, respondsTo: 'different_move' };

      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: validPuzzleState,
        validation: { isValid: true, message: 'State retrieved' }
      });

      const result = await StateManager.createAlternativeBranch(
        originalMove,
        differentParentMove,
        validPuzzle,
        mockRedis
      );

      expect(result.branch).toBeNull();
      expect(result.validation.isValid).toBe(false);
      expect(result.validation.errorCode).toBe(ValidationErrorCode.INVALID_REFERENCE);
      expect(result.validation.message).toBe('Alternative move must respond to the same parent as original move');
    });

    it('should handle branch creation failure', async () => {
      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: validPuzzleState,
        validation: { isValid: true, message: 'State retrieved' }
      });

      vi.mocked(PuzzleStateManager.createBranch).mockResolvedValue({
        branch: null,
        validation: { isValid: false, message: 'Branch creation failed' }
      });

      const result = await StateManager.createAlternativeBranch(
        originalMove,
        alternativeMove,
        validPuzzle,
        mockRedis
      );

      expect(result.branch).toBeNull();
      expect(result.validation.isValid).toBe(false);
      expect(result.validation.message).toBe('Branch creation failed');
    });
  });

  describe('mergeBranches', () => {
    let sourceBranch: Branch;
    let targetBranch: Branch;
    let stateWithBranches: PuzzleState;

    beforeEach(() => {
      sourceBranch = {
        id: 'source_branch',
        puzzleId: validPuzzle.id,
        parentMoveId: 'move_1',
        moves: [
          {
            id: 'source_move',
            puzzleId: validPuzzle.id,
            moveNumber: 2,
            claim: 'The left box contains the key',
            reason: 'Source reasoning',
            respondsTo: 'move_1',
            author: 'user1',
            submittedAt: new Date(),
            status: 'accepted',
            votes: { upvotes: 5, downvotes: 0 },
            branchId: 'source_branch'
          }
        ],
        isActive: true
      };

      targetBranch = {
        id: 'target_branch',
        puzzleId: validPuzzle.id,
        parentMoveId: 'move_1',
        moves: [
          {
            id: 'target_move',
            puzzleId: validPuzzle.id,
            moveNumber: 2,
            claim: 'The left box contains the key',
            reason: 'Target reasoning',
            respondsTo: 'move_1',
            author: 'user2',
            submittedAt: new Date(),
            status: 'accepted',
            votes: { upvotes: 7, downvotes: 0 },
            branchId: 'target_branch'
          }
        ],
        isActive: true
      };

      stateWithBranches = {
        ...validPuzzleState,
        branches: [sourceBranch, targetBranch]
      };
    });

    it('should merge compatible branches successfully', async () => {
      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: stateWithBranches,
        validation: { isValid: true, message: 'State retrieved' }
      });

      vi.mocked(PuzzleStateManager.savePuzzleState).mockResolvedValue({
        isValid: true,
        message: 'State saved'
      });

      const result = await StateManager.mergeBranches(
        validPuzzle.id,
        'source_branch',
        'target_branch',
        mockRedis
      );

      expect(result.mergedBranch).toBeDefined();
      expect(result.mergedBranch!.moves).toHaveLength(2);
      expect(result.mergedBranch!.mergedWith).toBe('source_branch');
      expect(result.validation.isValid).toBe(true);
    });

    it('should reject merging incompatible branches', async () => {
      const incompatibleBranch = {
        ...sourceBranch,
        moves: [
          {
            ...sourceBranch.moves[0],
            claim: 'The right box contains the key' // Different conclusion
          }
        ]
      };

      const stateWithIncompatibleBranches = {
        ...stateWithBranches,
        branches: [incompatibleBranch, targetBranch]
      };

      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: stateWithIncompatibleBranches,
        validation: { isValid: true, message: 'State retrieved' }
      });

      const result = await StateManager.mergeBranches(
        validPuzzle.id,
        'source_branch',
        'target_branch',
        mockRedis
      );

      expect(result.mergedBranch).toBeNull();
      expect(result.validation.isValid).toBe(false);
      expect(result.validation.errorCode).toBe(ValidationErrorCode.LOGICAL_CONTRADICTION);
      expect(result.validation.message).toBe('Branches have incompatible conclusions and cannot be merged');
    });

    it('should handle missing branches', async () => {
      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: validPuzzleState, // No branches
        validation: { isValid: true, message: 'State retrieved' }
      });

      const result = await StateManager.mergeBranches(
        validPuzzle.id,
        'nonexistent_source',
        'nonexistent_target',
        mockRedis
      );

      expect(result.mergedBranch).toBeNull();
      expect(result.validation.isValid).toBe(false);
      expect(result.validation.errorCode).toBe(ValidationErrorCode.MOVE_NOT_FOUND);
      expect(result.validation.message).toBe('One or both branches not found');
    });
  });

  describe('updateMoveVotes', () => {
    it('should update move votes and check for acceptance', async () => {
      const stateWithPendingMove = {
        ...validPuzzleState,
        acceptedMoves: [{ ...validMove, status: 'pending' as const }]
      };

      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: stateWithPendingMove,
        validation: { isValid: true, message: 'State retrieved' }
      });

      // Mock successful move validation
      vi.mocked(MoveValidator.validateMove).mockReturnValue({
        isValid: true,
        formatErrors: [],
        logicErrors: [],
        contradictions: [],
        warnings: []
      });

      // Mock successful state update
      const updatedState = { ...stateWithPendingMove, acceptedMoves: [{ ...validMove, status: 'accepted' }] };
      vi.mocked(PuzzleStateManager.addAcceptedMove).mockResolvedValue({
        updatedState,
        validation: { isValid: true, message: 'Move added' }
      });

      const result = await StateManager.updateMoveVotes(
        validMove.id,
        10,
        2,
        validPuzzle,
        mockRedis
      );

      expect(result.moveAccepted).toBe(true);
      expect(result.updatedState).toBeDefined();
      expect(result.validation.isValid).toBe(true);
    });

    it('should handle move not found', async () => {
      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: validPuzzleState,
        validation: { isValid: true, message: 'State retrieved' }
      });

      const result = await StateManager.updateMoveVotes(
        'nonexistent_move',
        10,
        2,
        validPuzzle,
        mockRedis
      );

      expect(result.moveAccepted).toBe(false);
      expect(result.validation.isValid).toBe(false);
      expect(result.validation.errorCode).toBe(ValidationErrorCode.MOVE_NOT_FOUND);
      expect(result.validation.message).toBe('Move not found');
    });

    it('should find moves in branches', async () => {
      const branchMove: Move = {
        ...validMove,
        id: 'branch_move',
        branchId: 'test_branch'
      };

      const branch: Branch = {
        id: 'test_branch',
        puzzleId: validPuzzle.id,
        parentMoveId: 'move_1',
        moves: [branchMove],
        isActive: true
      };

      const stateWithBranch = {
        ...validPuzzleState,
        branches: [branch]
      };

      vi.mocked(PuzzleStateManager.getPuzzleState).mockResolvedValue({
        state: stateWithBranch,
        validation: { isValid: true, message: 'State retrieved' }
      });

      // Mock successful move validation
      vi.mocked(MoveValidator.validateMove).mockReturnValue({
        isValid: true,
        formatErrors: [],
        logicErrors: [],
        contradictions: [],
        warnings: []
      });

      // Mock successful state update
      vi.mocked(PuzzleStateManager.addAcceptedMove).mockResolvedValue({
        updatedState: stateWithBranch,
        validation: { isValid: true, message: 'Move added' }
      });

      const result = await StateManager.updateMoveVotes(
        'branch_move',
        10,
        2,
        validPuzzle,
        mockRedis
      );

      expect(result.moveAccepted).toBe(true);
    });
  });
});