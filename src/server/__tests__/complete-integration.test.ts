import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import { redis } from '@devvit/web/server';
import puzzleRouter from '../routes/puzzle.js';
import moveRouter from '../routes/move.js';
import stateRouter from '../routes/state.js';
import solutionRouter from '../routes/solution.js';
import votesRouter from '../routes/votes.js';
import commentsRouter from '../routes/comments.js';
import challengesRouter from '../routes/challenges.js';
import { errorHandler } from '../middleware/errorHandler.js';

describe('Complete Integration Tests', () => {
  let app: express.Application;
  let testPuzzleId: string;
  let testMoveId: string;

  beforeEach(async () => {
    // Set up Express app with all routes
    app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    app.use(express.text());

    // Add all API routes
    app.use('/api/puzzle', puzzleRouter);
    app.use('/api/move', moveRouter);
    app.use('/api/state', stateRouter);
    app.use('/api/solution', solutionRouter);
    app.use('/api', votesRouter);
    app.use('/api', commentsRouter);
    app.use('/api', challengesRouter);
    app.use(errorHandler);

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

  describe('Complete Puzzle Lifecycle', () => {
    it('should handle complete puzzle creation to solution workflow', async () => {
      // Step 1: Create a puzzle
      const puzzleData = {
        seed: {
          story:
            'A mysterious locked room contains three colored boxes: red, blue, and green. Each box has a number written on it.',
          constraints: [
            'The red box number is twice the blue box number',
            'The sum of all three numbers equals 15',
            'The green box number is odd',
          ],
          winCondition: 'Determine the number on each colored box',
        },
        config: {
          upvoteThreshold: 3,
          timeWindow: 48,
          allowBranching: true,
        },
      };

      const createResponse = await request(app)
        .post('/api/puzzle/create')
        .send(puzzleData)
        .expect(200);

      expect(createResponse.body.status).toBe('success');
      expect(createResponse.body.data.id).toBeDefined();
      testPuzzleId = createResponse.body.data.id;

      // Step 2: Retrieve the created puzzle
      const getResponse = await request(app).get(`/api/puzzle/${testPuzzleId}`).expect(200);

      expect(getResponse.body.status).toBe('success');
      expect(getResponse.body.data.seed.story).toBe(puzzleData.seed.story);

      // Step 3: Submit a move
      const moveData = {
        puzzleId: testPuzzleId,
        claim: 'The blue box has the number 3',
        reason:
          'If blue = 3, then red = 6 (twice blue), and green = 6 to sum to 15, but green must be odd so this is incorrect',
        respondsTo: 'root',
      };

      const moveResponse = await request(app).post('/api/move/submit').send(moveData).expect(200);

      expect(moveResponse.body.status).toBe('success');
      expect(moveResponse.body.data.id).toBeDefined();
      testMoveId = moveResponse.body.data.id;

      // Step 4: Validate the move
      const validateResponse = await request(app)
        .get(`/api/move/${testMoveId}/validate`)
        .expect(200);

      expect(validateResponse.body.status).toBe('success');
      expect(validateResponse.body.data.isValid).toBeDefined();

      // Step 5: Get puzzle state
      const stateResponse = await request(app).get(`/api/state/${testPuzzleId}`).expect(200);

      expect(stateResponse.body.status).toBe('success');
      expect(stateResponse.body.data.puzzleId).toBe(testPuzzleId);

      // Step 6: Get tree structure
      const treeResponse = await request(app).get(`/api/tree/${testPuzzleId}`).expect(200);

      expect(treeResponse.body.status).toBe('success');
      expect(treeResponse.body.data.puzzleId).toBe(testPuzzleId);

      // Step 7: Submit a correct solution
      const solutionData = {
        claim: 'Red box: 8, Blue box: 4, Green box: 3',
        reason: 'Red (8) = 2 * Blue (4), sum = 8 + 4 + 3 = 15, Green (3) is odd',
        respondsTo: 'root',
      };

      const solutionResponse = await request(app)
        .post(`/api/solution/${testPuzzleId}/validate`)
        .send(solutionData)
        .expect(200);

      expect(solutionResponse.body.status).toBe('success');
      expect(solutionResponse.body.data.isValid).toBe(true);
    });

    it('should handle move branching workflow', async () => {
      // Create puzzle first
      const puzzleData = {
        seed: {
          story: 'Test branching puzzle',
          constraints: ['Constraint 1', 'Constraint 2'],
          winCondition: 'Solve the puzzle',
        },
        config: {
          upvoteThreshold: 2,
          timeWindow: 24,
          allowBranching: true,
        },
      };

      const createResponse = await request(app)
        .post('/api/puzzle/create')
        .send(puzzleData)
        .expect(200);

      testPuzzleId = createResponse.body.data.id;

      // Submit first move
      const move1Data = {
        puzzleId: testPuzzleId,
        claim: 'First claim',
        reason: 'First reasoning',
        respondsTo: 'root',
      };

      const move1Response = await request(app).post('/api/move/submit').send(move1Data).expect(200);

      const move1Id = move1Response.body.data.id;

      // Submit second move responding to first
      const move2Data = {
        puzzleId: testPuzzleId,
        claim: 'Second claim',
        reason: 'Second reasoning',
        respondsTo: move1Id,
      };

      const move2Response = await request(app).post('/api/move/submit').send(move2Data).expect(200);

      // Submit alternative branch from first move
      const branchData = {
        puzzleId: testPuzzleId,
        claim: 'Alternative claim',
        reason: 'Alternative reasoning',
        respondsTo: move1Id,
      };

      const branchResponse = await request(app)
        .post('/api/move/submit')
        .send(branchData)
        .expect(200);

      // Verify tree structure shows branching
      const treeResponse = await request(app).get(`/api/tree/${testPuzzleId}`).expect(200);

      expect(treeResponse.body.data.branches).toBeDefined();
      expect(treeResponse.body.data.branches.length).toBeGreaterThan(0);
    });

    it('should handle vote tracking integration', async () => {
      // Create puzzle
      const puzzleData = {
        seed: {
          story: 'Vote tracking test',
          constraints: ['Test constraint'],
          winCondition: 'Test win condition',
        },
        config: {
          upvoteThreshold: 5,
          timeWindow: 48,
          allowBranching: false,
        },
      };

      const createResponse = await request(app)
        .post('/api/puzzle/create')
        .send(puzzleData)
        .expect(200);

      testPuzzleId = createResponse.body.data.id;

      // Submit move
      const moveData = {
        puzzleId: testPuzzleId,
        claim: 'Test claim',
        reason: 'Test reasoning',
        respondsTo: 'root',
      };

      const moveResponse = await request(app).post('/api/move/submit').send(moveData).expect(200);

      testMoveId = moveResponse.body.data.id;

      // Test vote tracking endpoints
      const votesResponse = await request(app).get(`/api/votes/${testPuzzleId}`).expect(200);

      expect(votesResponse.body.status).toBe('success');
      expect(votesResponse.body.data.puzzleId).toBe(testPuzzleId);
    });

    it('should handle challenge resolution workflow', async () => {
      // Create puzzle and moves first
      const puzzleData = {
        seed: {
          story: 'Challenge test puzzle',
          constraints: ['Test constraint'],
          winCondition: 'Test win condition',
        },
        config: {
          upvoteThreshold: 3,
          timeWindow: 48,
          allowBranching: true,
        },
      };

      const createResponse = await request(app)
        .post('/api/puzzle/create')
        .send(puzzleData)
        .expect(200);

      testPuzzleId = createResponse.body.data.id;

      // Submit move to challenge
      const moveData = {
        puzzleId: testPuzzleId,
        claim: 'Challengeable claim',
        reason: 'Potentially flawed reasoning',
        respondsTo: 'root',
      };

      const moveResponse = await request(app).post('/api/move/submit').send(moveData).expect(200);

      testMoveId = moveResponse.body.data.id;

      // Submit challenge
      const challengeData = {
        moveId: testMoveId,
        reason: 'This move contains a logical flaw',
        evidence: 'The reasoning contradicts the given constraints',
      };

      const challengeResponse = await request(app)
        .post('/api/move/challenge')
        .send(challengeData)
        .expect(200);

      expect(challengeResponse.body.status).toBe('success');

      // Get challenges for puzzle
      const challengesResponse = await request(app)
        .get(`/api/challenges/${testPuzzleId}`)
        .expect(200);

      expect(challengesResponse.body.status).toBe('success');
      expect(challengesResponse.body.data.challenges).toBeDefined();
    });

    it('should handle comment parsing integration', async () => {
      // Create puzzle
      const puzzleData = {
        seed: {
          story: 'Comment parsing test',
          constraints: ['Test constraint'],
          winCondition: 'Test win condition',
        },
        config: {
          upvoteThreshold: 3,
          timeWindow: 48,
          allowBranching: true,
        },
      };

      const createResponse = await request(app)
        .post('/api/puzzle/create')
        .send(puzzleData)
        .expect(200);

      testPuzzleId = createResponse.body.data.id;

      // Test comment parsing
      const commentData = {
        puzzleId: testPuzzleId,
        commentText:
          "Move 1 — The answer is 42 — Reason: It's the answer to everything — Responds to: root",
      };

      const parseResponse = await request(app)
        .post('/api/comments/parse')
        .send(commentData)
        .expect(200);

      expect(parseResponse.body.status).toBe('success');
      expect(parseResponse.body.data.isValidMove).toBeDefined();

      // Get parsed comments
      const commentsResponse = await request(app).get(`/api/comments/${testPuzzleId}`).expect(200);

      expect(commentsResponse.body.status).toBe('success');
    });
  });

  describe('Error Handling Integration', () => {
    it('should handle invalid puzzle creation gracefully', async () => {
      const invalidPuzzleData = {
        seed: {
          story: '', // Invalid: empty story
          constraints: [],
          winCondition: '',
        },
        config: {
          upvoteThreshold: -1, // Invalid: negative threshold
          timeWindow: 0,
          allowBranching: true,
        },
      };

      const response = await request(app)
        .post('/api/puzzle/create')
        .send(invalidPuzzleData)
        .expect(400);

      expect(response.body.status).toBe('error');
      expect(response.body.message).toBeDefined();
    });

    it('should handle invalid move submission gracefully', async () => {
      const invalidMoveData = {
        puzzleId: 'nonexistent-puzzle',
        claim: '',
        reason: '',
        respondsTo: 'invalid-reference',
      };

      const response = await request(app)
        .post('/api/move/submit')
        .send(invalidMoveData)
        .expect(400);

      expect(response.body.status).toBe('error');
      expect(response.body.message).toBeDefined();
    });

    it('should handle nonexistent resource requests gracefully', async () => {
      const response = await request(app).get('/api/puzzle/nonexistent-id').expect(404);

      expect(response.body.status).toBe('error');
    });
  });

  describe('Performance and Scalability', () => {
    it('should handle multiple concurrent requests', async () => {
      // Create a puzzle first
      const puzzleData = {
        seed: {
          story: 'Concurrent test puzzle',
          constraints: ['Test constraint'],
          winCondition: 'Test win condition',
        },
        config: {
          upvoteThreshold: 3,
          timeWindow: 48,
          allowBranching: true,
        },
      };

      const createResponse = await request(app)
        .post('/api/puzzle/create')
        .send(puzzleData)
        .expect(200);

      testPuzzleId = createResponse.body.data.id;

      // Submit multiple moves concurrently
      const movePromises = Array.from({ length: 5 }, (_, i) =>
        request(app)
          .post('/api/move/submit')
          .send({
            puzzleId: testPuzzleId,
            claim: `Concurrent claim ${i + 1}`,
            reason: `Concurrent reasoning ${i + 1}`,
            respondsTo: 'root',
          })
      );

      const responses = await Promise.all(movePromises);

      // All requests should succeed
      responses.forEach((response) => {
        expect(response.status).toBe(200);
        expect(response.body.status).toBe('success');
      });
    });

    it('should handle large puzzle states efficiently', async () => {
      // Create puzzle with many constraints
      const largePuzzleData = {
        seed: {
          story: 'A complex puzzle with many constraints',
          constraints: Array.from({ length: 20 }, (_, i) => `Constraint ${i + 1}`),
          winCondition: 'Solve all constraints',
        },
        config: {
          upvoteThreshold: 3,
          timeWindow: 48,
          allowBranching: true,
        },
      };

      const createResponse = await request(app)
        .post('/api/puzzle/create')
        .send(largePuzzleData)
        .expect(200);

      testPuzzleId = createResponse.body.data.id;

      // Submit many moves to create a large state
      for (let i = 0; i < 10; i++) {
        await request(app)
          .post('/api/move/submit')
          .send({
            puzzleId: testPuzzleId,
            claim: `Large state claim ${i + 1}`,
            reason: `Large state reasoning ${i + 1}`,
            respondsTo: 'root',
          })
          .expect(200);
      }

      // Verify state retrieval is still efficient
      const startTime = Date.now();
      const stateResponse = await request(app).get(`/api/state/${testPuzzleId}`).expect(200);
      const endTime = Date.now();

      expect(stateResponse.body.status).toBe('success');
      expect(endTime - startTime).toBeLessThan(1000); // Should complete within 1 second
    });
  });
});
