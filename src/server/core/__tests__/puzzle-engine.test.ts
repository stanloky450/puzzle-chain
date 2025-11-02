/**
 * Unit tests for PuzzleEngine
 * Tests puzzle validation logic, creation, and solution checking
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { PuzzleEngine } from '../puzzle-engine.js';
import { CreatePuzzleRequest } from '../../../shared/types/api.js';
import { Puzzle, Move } from '../../../shared/types/models.js';
import { ValidationErrorCode } from '../../../shared/types/validation.js';

describe('PuzzleEngine', () => {
  let validPuzzleRequest: CreatePuzzleRequest;
  let validPuzzle: Puzzle;

  beforeEach(() => {
    validPuzzleRequest = {
      seed: {
        story: 'A mysterious locked room contains three boxes. One box contains a key, one contains a trap, and one is empty. You must determine which box contains the key without triggering the trap.',
        constraints: [
          'The key box is not adjacent to the trap box',
          'The empty box is between the key and trap boxes',
          'There are exactly three boxes in a row'
        ],
        winCondition: 'Identify which box contains the key and explain the logical reasoning'
      },
      config: {
        upvoteThreshold: 5,
        timeWindow: 24,
        allowBranching: true
      }
    };

    validPuzzle = {
      id: 'puzzle_test_123',
      postId: 'post_123',
      seed: validPuzzleRequest.seed,
      config: validPuzzleRequest.config,
      status: 'active',
      createdAt: new Date('2024-01-01T00:00:00Z')
    };
  });

  describe('createPuzzle', () => {
    it('should create a valid puzzle with proper structure', () => {
      const { puzzle, validation } = PuzzleEngine.createPuzzle('post_123', validPuzzleRequest);

      expect(validation.isValid).toBe(true);
      expect(puzzle).toBeDefined();
      expect(puzzle!.postId).toBe('post_123');
      expect(puzzle!.seed.story).toBe(validPuzzleRequest.seed.story);
      expect(puzzle!.seed.constraints).toEqual(validPuzzleRequest.seed.constraints);
      expect(puzzle!.seed.winCondition).toBe(validPuzzleRequest.seed.winCondition);
      expect(puzzle!.config).toEqual(validPuzzleRequest.config);
      expect(puzzle!.status).toBe('active');
      expect(puzzle!.id).toMatch(/^puzzle_/);
      expect(puzzle!.createdAt).toBeInstanceOf(Date);
    });

    it('should trim whitespace from seed components', () => {
      const requestWithWhitespace: CreatePuzzleRequest = {
        seed: {
          story: '  A story with whitespace  ',
          constraints: ['  constraint 1  ', '  constraint 2  ', ''],
          winCondition: '  win condition  '
        },
        config: validPuzzleRequest.config
      };

      const { puzzle, validation } = PuzzleEngine.createPuzzle('post_123', requestWithWhitespace);

      expect(validation.isValid).toBe(true);
      expect(puzzle!.seed.story).toBe('A story with whitespace');
      expect(puzzle!.seed.constraints).toEqual(['constraint 1', 'constraint 2']);
      expect(puzzle!.seed.winCondition).toBe('win condition');
    });

    it('should enforce minimum configuration values', () => {
      const requestWithInvalidConfig: CreatePuzzleRequest = {
        seed: validPuzzleRequest.seed,
        config: {
          upvoteThreshold: 0,
          timeWindow: 0,
          allowBranching: true
        }
      };

      const { puzzle, validation } = PuzzleEngine.createPuzzle('post_123', requestWithInvalidConfig);

      expect(validation.isValid).toBe(true);
      expect(puzzle!.config.upvoteThreshold).toBe(1);
      expect(puzzle!.config.timeWindow).toBe(1);
    });
  });

  describe('validatePuzzleSeed', () => {
    it('should validate a complete and correct puzzle seed', () => {
      const validation = PuzzleEngine.validatePuzzleSeed(validPuzzleRequest);

      expect(validation.isValid).toBe(true);
      expect(validation.seedErrors).toHaveLength(0);
      expect(validation.configErrors).toHaveLength(0);
    });

    it('should reject empty story', () => {
      const invalidRequest: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        seed: { ...validPuzzleRequest.seed, story: '' }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(invalidRequest);

      expect(validation.isValid).toBe(false);
      expect(validation.seedErrors).toContain('Story is required and cannot be empty');
    });

    it('should reject story that is too short', () => {
      const invalidRequest: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        seed: { ...validPuzzleRequest.seed, story: 'Too short' }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(invalidRequest);

      expect(validation.isValid).toBe(true); // Should be valid but with warning
      expect(validation.warnings).toContain('Story is quite short - consider adding more context');
    });

    it('should reject story that is too long', () => {
      const longStory = 'A'.repeat(2001);
      const invalidRequest: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        seed: { ...validPuzzleRequest.seed, story: longStory }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(invalidRequest);

      expect(validation.isValid).toBe(false);
      expect(validation.seedErrors).toContain('Story is too long (maximum 2000 characters)');
    });

    it('should reject empty constraints array', () => {
      const invalidRequest: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        seed: { ...validPuzzleRequest.seed, constraints: [] }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(invalidRequest);

      expect(validation.isValid).toBe(false);
      expect(validation.seedErrors).toContain('At least one constraint is required');
    });

    it('should reject all empty constraints', () => {
      const invalidRequest: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        seed: { ...validPuzzleRequest.seed, constraints: ['', '  ', ''] }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(invalidRequest);

      expect(validation.isValid).toBe(false);
      expect(validation.seedErrors).toContain('At least one non-empty constraint is required');
    });

    it('should reject too many constraints', () => {
      const tooManyConstraints = Array(21).fill('constraint');
      const invalidRequest: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        seed: { ...validPuzzleRequest.seed, constraints: tooManyConstraints }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(invalidRequest);

      expect(validation.isValid).toBe(false);
      expect(validation.seedErrors).toContain('Too many constraints (maximum 20)');
    });

    it('should warn about duplicate constraints', () => {
      const duplicateConstraints = ['constraint 1', 'Constraint 1', 'constraint 2'];
      const requestWithDuplicates: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        seed: { ...validPuzzleRequest.seed, constraints: duplicateConstraints }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(requestWithDuplicates);

      expect(validation.isValid).toBe(true);
      expect(validation.warnings).toContain('Some constraints appear to be duplicates');
    });

    it('should reject empty win condition', () => {
      const invalidRequest: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        seed: { ...validPuzzleRequest.seed, winCondition: '' }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(invalidRequest);

      expect(validation.isValid).toBe(false);
      expect(validation.seedErrors).toContain('Win condition is required and cannot be empty');
    });

    it('should warn about short win condition', () => {
      const invalidRequest: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        seed: { ...validPuzzleRequest.seed, winCondition: 'Too short' }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(invalidRequest);

      expect(validation.isValid).toBe(true);
      expect(validation.warnings).toContain('Win condition is quite short - consider being more specific');
    });

    it('should reject win condition that is too long', () => {
      const longWinCondition = 'A'.repeat(501);
      const invalidRequest: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        seed: { ...validPuzzleRequest.seed, winCondition: longWinCondition }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(invalidRequest);

      expect(validation.isValid).toBe(false);
      expect(validation.seedErrors).toContain('Win condition is too long (maximum 500 characters)');
    });

    it('should reject invalid upvote threshold', () => {
      const invalidRequest: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        config: { ...validPuzzleRequest.config, upvoteThreshold: 0 }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(invalidRequest);

      expect(validation.isValid).toBe(false);
      expect(validation.configErrors).toContain('Upvote threshold must be a positive integer');
    });

    it('should warn about high upvote threshold', () => {
      const requestWithHighThreshold: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        config: { ...validPuzzleRequest.config, upvoteThreshold: 101 }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(requestWithHighThreshold);

      expect(validation.isValid).toBe(true);
      expect(validation.warnings).toContain('High upvote threshold may make puzzle progression very slow');
    });

    it('should reject invalid time window', () => {
      const invalidRequest: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        config: { ...validPuzzleRequest.config, timeWindow: 0 }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(invalidRequest);

      expect(validation.isValid).toBe(false);
      expect(validation.configErrors).toContain('Time window must be a positive integer (hours)');
    });

    it('should warn about very long time window', () => {
      const requestWithLongWindow: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        config: { ...validPuzzleRequest.config, timeWindow: 200 }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(requestWithLongWindow);

      expect(validation.isValid).toBe(true);
      expect(validation.warnings).toContain('Very long time window may reduce engagement');
    });

    it('should reject invalid branching configuration', () => {
      const invalidRequest: CreatePuzzleRequest = {
        ...validPuzzleRequest,
        config: { ...validPuzzleRequest.config, allowBranching: 'invalid' as any }
      };

      const validation = PuzzleEngine.validatePuzzleSeed(invalidRequest);

      expect(validation.isValid).toBe(false);
      expect(validation.configErrors).toContain('Branching configuration must be a boolean value');
    });
  });

  describe('initializePuzzleState', () => {
    it('should create initial puzzle state correctly', () => {
      const state = PuzzleEngine.initializePuzzleState(validPuzzle);

      expect(state.puzzleId).toBe(validPuzzle.id);
      expect(state.acceptedMoves).toEqual([]);
      expect(state.branches).toEqual([]);
      expect(state.currentLogicalState).toEqual([]);
      expect(state.remainingGoals).toEqual([validPuzzle.seed.winCondition]);
      expect(state.isSolved).toBe(false);
      expect(state.solutionPath).toBeUndefined();
    });
  });

  describe('checkSolution', () => {
    let solutionPath: Move[];

    beforeEach(() => {
      solutionPath = [
        {
          id: 'move_1',
          puzzleId: validPuzzle.id,
          moveNumber: 1,
          claim: 'The middle box is empty',
          reason: 'Based on constraint that empty box is between key and trap',
          respondsTo: 'root',
          author: 'user1',
          submittedAt: new Date(),
          status: 'accepted',
          votes: { upvotes: 10, downvotes: 0 }
        }
      ];
    });

    it('should validate a correct solution', () => {
      const solutionClaim = 'The left box contains the key based on logical deduction';
      const result = PuzzleEngine.checkSolution(validPuzzle, solutionClaim, solutionPath);

      expect(result.isValid).toBe(true);
      expect(result.message).toBe('Solution appears valid');
      expect(result.details).toBeDefined();
      expect(result.details?.pathLength).toBe(1);
    });

    it('should reject solution with invalid parameters', () => {
      const result = PuzzleEngine.checkSolution(null as any, '', []);

      expect(result.isValid).toBe(false);
      expect(result.errorCode).toBe(ValidationErrorCode.INVALID_REFERENCE);
      expect(result.message).toBe('Invalid solution parameters');
    });

    it('should reject solution for inactive puzzle', () => {
      const inactivePuzzle = { ...validPuzzle, status: 'solved' as const };
      const result = PuzzleEngine.checkSolution(inactivePuzzle, 'solution', solutionPath);

      expect(result.isValid).toBe(false);
      expect(result.errorCode).toBe(ValidationErrorCode.PUZZLE_INACTIVE);
      expect(result.message).toBe('Puzzle is not active');
    });

    it('should reject solution that does not address win condition', () => {
      const irrelevantClaim = 'The weather is nice today';
      const result = PuzzleEngine.checkSolution(validPuzzle, irrelevantClaim, solutionPath);

      expect(result.isValid).toBe(false);
      expect(result.errorCode).toBe(ValidationErrorCode.LOGICAL_CONTRADICTION);
      expect(result.message).toBe('Solution claim does not address the win condition');
    });

    it('should reject solution with empty path', () => {
      const solutionClaim = 'The left box contains the key';
      const result = PuzzleEngine.checkSolution(validPuzzle, solutionClaim, []);

      expect(result.isValid).toBe(false);
      expect(result.errorCode).toBe(ValidationErrorCode.INVALID_REFERENCE);
      expect(result.message).toBe('Solution path cannot be empty');
    });
  });

  describe('updatePuzzleConfig', () => {
    it('should update puzzle configuration successfully', () => {
      const configUpdate = { upvoteThreshold: 10, timeWindow: 48 };
      const { updatedPuzzle, validation } = PuzzleEngine.updatePuzzleConfig(validPuzzle, configUpdate);

      expect(validation.isValid).toBe(true);
      expect(updatedPuzzle).toBeDefined();
      expect(updatedPuzzle!.config.upvoteThreshold).toBe(10);
      expect(updatedPuzzle!.config.timeWindow).toBe(48);
      expect(updatedPuzzle!.config.allowBranching).toBe(validPuzzle.config.allowBranching);
    });

    it('should reject configuration update for solved puzzle', () => {
      const solvedPuzzle = { ...validPuzzle, status: 'solved' as const };
      const configUpdate = { upvoteThreshold: 10 };
      const { updatedPuzzle, validation } = PuzzleEngine.updatePuzzleConfig(solvedPuzzle, configUpdate);

      expect(validation.isValid).toBe(false);
      expect(updatedPuzzle).toBeNull();
      expect(validation.errorCode).toBe(ValidationErrorCode.PUZZLE_ALREADY_SOLVED);
      expect(validation.message).toBe('Cannot update configuration of solved puzzle');
    });

    it('should reject invalid configuration update', () => {
      const invalidUpdate = { upvoteThreshold: -1 };
      const { updatedPuzzle, validation } = PuzzleEngine.updatePuzzleConfig(validPuzzle, invalidUpdate);

      expect(validation.isValid).toBe(false);
      expect(updatedPuzzle).toBeNull();
      expect(validation.errorCode).toBe(ValidationErrorCode.INVALID_UPVOTE_THRESHOLD);
      expect(validation.message).toBe('Invalid configuration update');
    });

    it('should partially update configuration', () => {
      const partialUpdate = { allowBranching: false };
      const { updatedPuzzle, validation } = PuzzleEngine.updatePuzzleConfig(validPuzzle, partialUpdate);

      expect(validation.isValid).toBe(true);
      expect(updatedPuzzle!.config.allowBranching).toBe(false);
      expect(updatedPuzzle!.config.upvoteThreshold).toBe(validPuzzle.config.upvoteThreshold);
      expect(updatedPuzzle!.config.timeWindow).toBe(validPuzzle.config.timeWindow);
    });
  });
});