/**
 * Unit tests for MoveValidator
 * Tests move format parsing and validation, logical consistency checking
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { MoveValidator } from '../move-validator.js';
import { Puzzle, PuzzleState, Move } from '../../../shared/types/models.js';

describe('MoveValidator', () => {
  let validPuzzle: Puzzle;
  let validPuzzleState: PuzzleState;
  let validMoveText: string;

  beforeEach(() => {
    validPuzzle = {
      id: 'puzzle_test_123',
      postId: 'post_123',
      seed: {
        story: 'A mysterious locked room contains three boxes.',
        constraints: [
          'The key box is not adjacent to the trap box',
          'The empty box is between the key and trap boxes',
          'There are exactly three boxes in a row'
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
      acceptedMoves: [
        {
          id: 'move_1',
          puzzleId: validPuzzle.id,
          moveNumber: 1,
          claim: 'The middle box is empty',
          reason: 'Based on the constraint that the empty box is between the key and trap boxes',
          respondsTo: 'root',
          author: 'user1',
          submittedAt: new Date(),
          status: 'accepted',
          votes: { upvotes: 10, downvotes: 0 }
        }
      ],
      branches: [],
      currentLogicalState: ['The middle box is empty'],
      remainingGoals: ['Identify which box contains the key'],
      isSolved: false
    };

    validMoveText = 'Move 2 — The left box contains the key — Reason: Since the middle box is empty and the key box cannot be adjacent to the trap box, the left box must contain the key — Responds to: move_1';
  });

  describe('validateMoveFormat', () => {
    it('should validate a correctly formatted move', () => {
      const validation = MoveValidator.validateMoveFormat(validMoveText);

      expect(validation.hasValidStructure).toBe(true);
      expect(validation.hasClaim).toBe(true);
      expect(validation.hasReason).toBe(true);
      expect(validation.hasRespondsTo).toBe(true);
      expect(validation.errors).toHaveLength(0);
    });

    it('should reject empty move text', () => {
      const validation = MoveValidator.validateMoveFormat('');

      expect(validation.hasValidStructure).toBe(false);
      expect(validation.errors).toContain('Move text cannot be empty');
    });

    it('should reject move without proper format', () => {
      const invalidMove = 'This is not a properly formatted move';
      const validation = MoveValidator.validateMoveFormat(invalidMove);

      expect(validation.hasValidStructure).toBe(false);
      expect(validation.errors).toContain('Move must follow format: "Move # — [Claim] — Reason: [justification] — Responds to: [prior move]"');
    });

    it('should provide specific feedback for missing components', () => {
      const moveWithoutReason = 'Move 1 — Some claim — Responds to: root';
      const validation = MoveValidator.validateMoveFormat(moveWithoutReason);

      expect(validation.hasValidStructure).toBe(false);
      expect(validation.errors).toContain('Move must include "Reason:" section');
    });

    it('should reject invalid move number', () => {
      const moveWithInvalidNumber = 'Move abc — Claim — Reason: justification — Responds to: root';
      const validation = MoveValidator.validateMoveFormat(moveWithInvalidNumber);

      expect(validation.hasValidStructure).toBe(false);
      expect(validation.errors).toContain('Move number must be a positive integer');
    });

    it('should reject zero or negative move number', () => {
      const moveWithZero = 'Move 0 — Claim — Reason: justification — Responds to: root';
      const validation = MoveValidator.validateMoveFormat(moveWithZero);

      expect(validation.hasValidStructure).toBe(false);
      expect(validation.errors).toContain('Move number must be a positive integer');
    });

    it('should reject empty claim', () => {
      const moveWithEmptyClaim = 'Move 1 —  — Reason: justification — Responds to: root';
      const validation = MoveValidator.validateMoveFormat(moveWithEmptyClaim);

      expect(validation.hasValidStructure).toBe(false);
      expect(validation.errors).toContain('Claim cannot be empty');
    });

    it('should reject claim that is too short', () => {
      const moveWithShortClaim = 'Move 1 — Short — Reason: This is a longer justification for the claim — Responds to: root';
      const validation = MoveValidator.validateMoveFormat(moveWithShortClaim);

      expect(validation.hasValidStructure).toBe(false);
      expect(validation.errors).toContain('Claim is too short - provide more detail');
    });

    it('should reject claim that is too long', () => {
      const longClaim = 'A'.repeat(501);
      const moveWithLongClaim = `Move 1 — ${longClaim} — Reason: justification — Responds to: root`;
      const validation = MoveValidator.validateMoveFormat(moveWithLongClaim);

      expect(validation.hasValidStructure).toBe(false);
      expect(validation.errors).toContain('Claim is too long (maximum 500 characters)');
    });

    it('should reject empty reason', () => {
      const moveWithEmptyReason = 'Move 1 — Valid claim here — Reason:  — Responds to: root';
      const validation = MoveValidator.validateMoveFormat(moveWithEmptyReason);

      expect(validation.hasValidStructure).toBe(false);
      expect(validation.errors).toContain('Reason cannot be empty');
    });

    it('should reject reason that is too short', () => {
      const moveWithShortReason = 'Move 1 — Valid claim here — Reason: Short — Responds to: root';
      const validation = MoveValidator.validateMoveFormat(moveWithShortReason);

      expect(validation.hasValidStructure).toBe(false);
      expect(validation.errors).toContain('Reason is too short - provide more justification');
    });

    it('should reject reason that is too long', () => {
      const longReason = 'A'.repeat(1001);
      const moveWithLongReason = `Move 1 — Valid claim here — Reason: ${longReason} — Responds to: root`;
      const validation = MoveValidator.validateMoveFormat(moveWithLongReason);

      expect(validation.hasValidStructure).toBe(false);
      expect(validation.errors).toContain('Reason is too long (maximum 1000 characters)');
    });

    it('should reject empty responds to', () => {
      const moveWithEmptyRespondsTo = 'Move 1 — Valid claim here — Reason: Valid justification here — Responds to: ';
      const validation = MoveValidator.validateMoveFormat(moveWithEmptyRespondsTo);

      expect(validation.hasValidStructure).toBe(false);
      expect(validation.errors).toContain('Responds to cannot be empty');
    });
  });

  describe('parseMove', () => {
    it('should parse a valid move correctly', () => {
      const move = MoveValidator.parseMove(validMoveText, validPuzzle.id, 'user2');

      expect(move).toBeDefined();
      expect(move!.puzzleId).toBe(validPuzzle.id);
      expect(move!.moveNumber).toBe(2);
      expect(move!.claim).toBe('The left box contains the key');
      expect(move!.reason).toBe('Since the middle box is empty and the key box cannot be adjacent to the trap box, the left box must contain the key');
      expect(move!.respondsTo).toBe('move_1');
      expect(move!.author).toBe('user2');
      expect(move!.status).toBe('pending');
      expect(move!.votes.upvotes).toBe(0);
      expect(move!.votes.downvotes).toBe(0);
      expect(move!.id).toMatch(/^move_/);
      expect(move!.submittedAt).toBeInstanceOf(Date);
    });

    it('should return null for invalid move format', () => {
      const invalidMove = 'This is not a valid move format';
      const move = MoveValidator.parseMove(invalidMove, validPuzzle.id, 'user2');

      expect(move).toBeNull();
    });

    it('should handle responds to root', () => {
      const rootMove = 'Move 1 — Initial claim — Reason: Starting the logical chain — Responds to: root';
      const move = MoveValidator.parseMove(rootMove, validPuzzle.id, 'user1');

      expect(move).toBeDefined();
      expect(move!.respondsTo).toBe('root');
    });
  });

  describe('validateMove', () => {
    it('should validate a complete valid move', () => {
      const validation = MoveValidator.validateMove(validMoveText, validPuzzle, validPuzzleState);

      expect(validation.isValid).toBe(true);
      expect(validation.formatErrors).toHaveLength(0);
      expect(validation.logicErrors).toHaveLength(0);
      expect(validation.contradictions).toHaveLength(0);
    });

    it('should reject move with format errors', () => {
      const invalidMove = 'Invalid move format';
      const validation = MoveValidator.validateMove(invalidMove, validPuzzle, validPuzzleState);

      expect(validation.isValid).toBe(false);
      expect(validation.formatErrors.length).toBeGreaterThan(0);
    });

    it('should detect logical contradictions', () => {
      const contradictoryMove = 'Move 2 — The middle box is not empty — Reason: Contradicting the accepted move — Responds to: move_1';
      const validation = MoveValidator.validateMove(contradictoryMove, validPuzzle, validPuzzleState);

      expect(validation.isValid).toBe(false);
      expect(validation.contradictions.length).toBeGreaterThan(0);
    });
  });

  describe('validateLogicalConsistency', () => {
    it('should validate consistent move', () => {
      const validation = MoveValidator.validateLogicalConsistency(validMoveText, validPuzzle, validPuzzleState);

      expect(validation.isConsistent).toBe(true);
      expect(validation.contradictions).toHaveLength(0);
    });

    it('should detect invalid reference to non-existent move', () => {
      const moveWithInvalidReference = 'Move 2 — Some claim — Reason: justification — Responds to: nonexistent_move';
      const validation = MoveValidator.validateLogicalConsistency(moveWithInvalidReference, validPuzzle, validPuzzleState);

      expect(validation.isConsistent).toBe(false);
      expect(validation.contradictions).toContainEqual(
        expect.objectContaining({
          type: 'logical',
          description: 'Referenced move "nonexistent_move" not found in accepted moves'
        })
      );
    });

    it('should generate warnings for potential issues', () => {
      const longClaimMove = `Move 2 — ${'A'.repeat(350)} — Reason: This is a reasonable justification — Responds to: root`;
      const validation = MoveValidator.validateLogicalConsistency(longClaimMove, validPuzzle, validPuzzleState);

      expect(validation.warnings).toContain('Very long claim - consider breaking into multiple moves');
    });

    it('should warn about short reasoning', () => {
      const shortReasonMove = 'Move 2 — Valid claim — Reason: Short reason — Responds to: root';
      const validation = MoveValidator.validateLogicalConsistency(shortReasonMove, validPuzzle, validPuzzleState);

      expect(validation.warnings).toContain('Short reasoning - consider providing more justification');
    });

    it('should warn about similar claims', () => {
      const similarMove = 'Move 2 — The middle box is empty again — Reason: Different reasoning for same claim — Responds to: root';
      const validation = MoveValidator.validateLogicalConsistency(similarMove, validPuzzle, validPuzzleState);

      expect(validation.warnings).toContain('Claim is very similar to existing accepted moves');
    });
  });

  describe('checkConstraintViolations', () => {
    it('should detect constraint violations', () => {
      const move: Move = {
        id: 'test_move',
        puzzleId: validPuzzle.id,
        moveNumber: 2,
        claim: 'The key box is adjacent to the trap box',
        reason: 'This violates the constraint',
        respondsTo: 'root',
        author: 'user1',
        submittedAt: new Date(),
        status: 'pending',
        votes: { upvotes: 0, downvotes: 0 }
      };

      const violations = MoveValidator.checkConstraintViolations(move, validPuzzle.seed.constraints);

      expect(violations.length).toBeGreaterThan(0);
      expect(violations[0].type).toBe('constraint_violation');
    });

    it('should not flag valid moves', () => {
      const move: Move = {
        id: 'test_move',
        puzzleId: validPuzzle.id,
        moveNumber: 2,
        claim: 'The left box contains the key',
        reason: 'This follows the constraints',
        respondsTo: 'root',
        author: 'user1',
        submittedAt: new Date(),
        status: 'pending',
        votes: { upvotes: 0, downvotes: 0 }
      };

      const violations = MoveValidator.checkConstraintViolations(move, validPuzzle.seed.constraints);

      expect(violations).toHaveLength(0);
    });
  });

  describe('detectContradictions', () => {
    it('should detect direct contradictions', () => {
      const newMove: Move = {
        id: 'new_move',
        puzzleId: validPuzzle.id,
        moveNumber: 2,
        claim: 'The middle box is not empty',
        reason: 'Contradicting previous move',
        respondsTo: 'move_1',
        author: 'user2',
        submittedAt: new Date(),
        status: 'pending',
        votes: { upvotes: 0, downvotes: 0 }
      };

      const contradictions = MoveValidator.detectContradictions(newMove, validPuzzleState.acceptedMoves);

      expect(contradictions.length).toBeGreaterThan(0);
      expect(contradictions[0].type).toBe('logical');
      expect(contradictions[0].conflictingMoveId).toBe('move_1');
    });

    it('should detect mutually exclusive claims', () => {
      const acceptedMove: Move = {
        id: 'accepted_move',
        puzzleId: validPuzzle.id,
        moveNumber: 1,
        claim: 'The box is always locked',
        reason: 'Based on evidence',
        respondsTo: 'root',
        author: 'user1',
        submittedAt: new Date(),
        status: 'accepted',
        votes: { upvotes: 10, downvotes: 0 }
      };

      const newMove: Move = {
        id: 'new_move',
        puzzleId: validPuzzle.id,
        moveNumber: 2,
        claim: 'The box is never locked',
        reason: 'Contradicting evidence',
        respondsTo: 'root',
        author: 'user2',
        submittedAt: new Date(),
        status: 'pending',
        votes: { upvotes: 0, downvotes: 0 }
      };

      const contradictions = MoveValidator.detectContradictions(newMove, [acceptedMove]);

      expect(contradictions.length).toBeGreaterThan(0);
      expect(contradictions[0].type).toBe('logical');
    });

    it('should not flag non-contradictory moves', () => {
      const newMove: Move = {
        id: 'new_move',
        puzzleId: validPuzzle.id,
        moveNumber: 2,
        claim: 'The left box contains the key',
        reason: 'Following from the empty middle box',
        respondsTo: 'move_1',
        author: 'user2',
        submittedAt: new Date(),
        status: 'pending',
        votes: { upvotes: 0, downvotes: 0 }
      };

      const contradictions = MoveValidator.detectContradictions(newMove, validPuzzleState.acceptedMoves);

      expect(contradictions).toHaveLength(0);
    });
  });

  describe('detectCircularReasoning', () => {
    it('should detect circular reasoning in move chain', () => {
      const acceptedMoves: Move[] = [
        {
          id: 'move_1',
          puzzleId: validPuzzle.id,
          moveNumber: 1,
          claim: 'A leads to B',
          reason: 'Because of C',
          respondsTo: 'move_3',
          author: 'user1',
          submittedAt: new Date(),
          status: 'accepted',
          votes: { upvotes: 10, downvotes: 0 }
        },
        {
          id: 'move_2',
          puzzleId: validPuzzle.id,
          moveNumber: 2,
          claim: 'B leads to C',
          reason: 'Because of A',
          respondsTo: 'move_1',
          author: 'user2',
          submittedAt: new Date(),
          status: 'accepted',
          votes: { upvotes: 10, downvotes: 0 }
        },
        {
          id: 'move_3',
          puzzleId: validPuzzle.id,
          moveNumber: 3,
          claim: 'C leads to A',
          reason: 'Because of B',
          respondsTo: 'move_2',
          author: 'user3',
          submittedAt: new Date(),
          status: 'accepted',
          votes: { upvotes: 10, downvotes: 0 }
        }
      ];

      const newMove: Move = {
        id: 'new_move',
        puzzleId: validPuzzle.id,
        moveNumber: 4,
        claim: 'New claim',
        reason: 'Based on circular logic',
        respondsTo: 'move_1',
        author: 'user4',
        submittedAt: new Date(),
        status: 'pending',
        votes: { upvotes: 0, downvotes: 0 }
      };

      const circularReasoning = MoveValidator.detectCircularReasoning(newMove, acceptedMoves);

      expect(circularReasoning).toBeDefined();
      expect(circularReasoning!.type).toBe('logical');
      expect(circularReasoning!.description).toBe('Circular reasoning detected in move chain');
    });

    it('should not flag valid linear reasoning', () => {
      const newMove: Move = {
        id: 'new_move',
        puzzleId: validPuzzle.id,
        moveNumber: 2,
        claim: 'Following logically',
        reason: 'Based on previous move',
        respondsTo: 'move_1',
        author: 'user2',
        submittedAt: new Date(),
        status: 'pending',
        votes: { upvotes: 0, downvotes: 0 }
      };

      const circularReasoning = MoveValidator.detectCircularReasoning(newMove, validPuzzleState.acceptedMoves);

      expect(circularReasoning).toBeNull();
    });
  });
});