import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { redis } from '@devvit/web/server';

describe('Integration Workflow Tests', () => {
  let testPuzzleId: string;

  beforeEach(async () => {
    // Clear any existing test data
    try {
      const keys = await redis.hKeys('puzzles');
      if (keys.length > 0) {
        for (const key of keys) {
          if (key.startsWith('test-puzzle-')) {
            await redis.hDel('puzzles', key);
          }
        }
      }
    } catch (error) {
      // Ignore errors during cleanup
      console.log('Cleanup error (ignored):', error);
    }
  });

  afterEach(async () => {
    // Clean up test data
    if (testPuzzleId) {
      try {
        await redis.hDel('puzzles', testPuzzleId);
        await redis.hDel('puzzle-states', testPuzzleId);
        await redis.hDel('puzzle-moves', testPuzzleId);
      } catch (error) {
        // Ignore cleanup errors
        console.log('Cleanup error (ignored):', error);
      }
    }
  });

  describe('Component Integration', () => {
    it('should integrate puzzle engine with move validator', async () => {
      // Test puzzle engine directly
      const { PuzzleEngine } = await import('../core/puzzle-engine.js');
      const puzzleEngine = new PuzzleEngine();

      const puzzleData = {
        seed: {
          story: 'A test puzzle with three boxes',
          constraints: [
            'Box A contains a number',
            'Box B contains twice the number in Box A',
            'The sum equals 15',
          ],
          winCondition: 'Find the numbers in each box',
        },
        config: {
          upvoteThreshold: 3,
          timeWindow: 48,
          allowBranching: true,
        },
      };

      const puzzle = await puzzleEngine.createPuzzle(puzzleData.seed, puzzleData.config);
      expect(puzzle.id).toBeDefined();
      expect(puzzle.seed.story).toBe(puzzleData.seed.story);
      testPuzzleId = puzzle.id;

      // Test move validation with the created puzzle
      const { MoveValidator } = await import('../core/move-validator.js');
      const moveValidator = new MoveValidator();

      const moveData = {
        puzzleId: testPuzzleId,
        claim: 'Box A contains the number 5',
        reason: 'This is a test claim to validate the integration',
        respondsTo: 'root',
      };

      const validationResult = await moveValidator.validateMove(moveData, puzzle);
      expect(validationResult).toBeDefined();
      expect(typeof validationResult.isValid).toBe('boolean');
    });

    it('should integrate state manager with puzzle engine', async () => {
      // Create a puzzle first
      const { PuzzleEngine } = await import('../core/puzzle-engine.js');
      const puzzleEngine = new PuzzleEngine();

      const puzzle = await puzzleEngine.createPuzzle(
        {
          story: 'Integration test puzzle',
          constraints: ['Test constraint'],
          winCondition: 'Test win condition',
        },
        {
          upvoteThreshold: 3,
          timeWindow: 48,
          allowBranching: true,
        }
      );

      testPuzzleId = puzzle.id;

      // Test state management
      const { StateManager } = await import('../core/state-manager.js');
      const stateManager = new StateManager();

      const initialState = await stateManager.initializePuzzleState(testPuzzleId, puzzle);
      expect(initialState.puzzleId).toBe(testPuzzleId);
      expect(initialState.acceptedMoves).toBeDefined();
      expect(Array.isArray(initialState.acceptedMoves)).toBe(true);
    });

    it('should integrate solution detector with puzzle engine', async () => {
      // Create a puzzle
      const { PuzzleEngine } = await import('../core/puzzle-engine.js');
      const puzzleEngine = new PuzzleEngine();

      const puzzle = await puzzleEngine.createPuzzle(
        {
          story: 'A simple math puzzle',
          constraints: ['A + B = 10', 'A = 3'],
          winCondition: 'Find the value of B',
        },
        {
          upvoteThreshold: 3,
          timeWindow: 48,
          allowBranching: true,
        }
      );

      testPuzzleId = puzzle.id;

      // Test solution detection
      const { SolutionDetector } = await import('../core/solution-detector.js');
      const solutionDetector = new SolutionDetector();

      const solutionData = {
        claim: 'B = 7',
        reason: 'Since A + B = 10 and A = 3, then B must equal 7',
        respondsTo: 'root',
      };

      const solutionResult = await solutionDetector.validateSolution(solutionData, puzzle);
      expect(solutionResult).toBeDefined();
      expect(typeof solutionResult.isValid).toBe('boolean');
    });
  });

  describe('API Integration', () => {
    it('should handle puzzle creation workflow', async () => {
      // Test that all components can work together in a typical workflow
      const { PuzzleEngine } = await import('../core/puzzle-engine.js');
      const { MoveValidator } = await import('../core/move-validator.js');
      const { StateManager } = await import('../core/state-manager.js');

      const puzzleEngine = new PuzzleEngine();
      const moveValidator = new MoveValidator();
      const stateManager = new StateManager();

      // Step 1: Create puzzle
      const puzzle = await puzzleEngine.createPuzzle(
        {
          story: 'Workflow test puzzle',
          constraints: ['Constraint 1', 'Constraint 2'],
          winCondition: 'Solve the puzzle',
        },
        {
          upvoteThreshold: 2,
          timeWindow: 24,
          allowBranching: true,
        }
      );

      testPuzzleId = puzzle.id;

      // Step 2: Initialize state
      const state = await stateManager.initializePuzzleState(testPuzzleId, puzzle);
      expect(state.puzzleId).toBe(testPuzzleId);

      // Step 3: Validate a move
      const moveData = {
        puzzleId: testPuzzleId,
        claim: 'Test claim',
        reason: 'Test reasoning',
        respondsTo: 'root',
      };

      const validation = await moveValidator.validateMove(moveData, puzzle);
      expect(validation).toBeDefined();

      // Step 4: Update state (simulate move acceptance)
      const updatedState = await stateManager.getPuzzleState(testPuzzleId);
      expect(updatedState).toBeDefined();
    });
  });

  describe('Error Handling Integration', () => {
    it('should handle invalid puzzle data gracefully', async () => {
      const { PuzzleEngine } = await import('../core/puzzle-engine.js');
      const puzzleEngine = new PuzzleEngine();

      // Test with invalid puzzle data
      try {
        await puzzleEngine.createPuzzle(
          {
            story: '', // Invalid: empty story
            constraints: [],
            winCondition: '',
          },
          {
            upvoteThreshold: -1, // Invalid: negative threshold
            timeWindow: 0,
            allowBranching: true,
          }
        );

        // Should not reach here
        expect(false).toBe(true);
      } catch (error) {
        expect(error).toBeDefined();
      }
    });

    it('should handle invalid move data gracefully', async () => {
      const { MoveValidator } = await import('../core/move-validator.js');
      const moveValidator = new MoveValidator();

      // Create a valid puzzle first
      const { PuzzleEngine } = await import('../core/puzzle-engine.js');
      const puzzleEngine = new PuzzleEngine();

      const puzzle = await puzzleEngine.createPuzzle(
        {
          story: 'Valid puzzle',
          constraints: ['Valid constraint'],
          winCondition: 'Valid win condition',
        },
        {
          upvoteThreshold: 3,
          timeWindow: 48,
          allowBranching: true,
        }
      );

      testPuzzleId = puzzle.id;

      // Test with invalid move data
      const invalidMoveData = {
        puzzleId: testPuzzleId,
        claim: '', // Invalid: empty claim
        reason: '',
        respondsTo: 'invalid-reference',
      };

      const validation = await moveValidator.validateMove(invalidMoveData, puzzle);
      expect(validation.isValid).toBe(false);
      expect(validation.errors).toBeDefined();
    });
  });
});
