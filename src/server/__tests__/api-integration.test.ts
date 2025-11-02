/**
 * Integration tests for API endpoints
 * Tests complete request/response cycles, error handling, and Redis integration
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { CreatePuzzleRequest, SubmitMoveRequest, ValidateSolutionRequest } from '../../shared/types/api.js';
import { Puzzle, Move, PuzzleState } from '../../shared/types/models.js';

// Mock the Devvit web server module
const mockRedis = {
  get: vi.fn(),
  set: vi.fn(),
  incrBy: vi.fn(),
};

const mockContext = {
  postId: 'test_post_123',
  userId: 'test_user_456',
  subredditName: 'test_subreddit',
};

vi.mock('@devvit/web/server', () => ({
  redis: mockRedis,
  context: mockContext,
  createServer: (app: express.Application) => app,
}));

// Import the server after mocking
import puzzleRouter from '../routes/puzzle.js';
import moveRouter from '../routes/move.js';
import stateRouter from '../routes/state.js';

describe('API Integration Tests', () => {
  let app: express.Application;

  beforeEach(() => {
    // Create a fresh Express app for each test
    app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    app.use(express.text());

    // Mount the routers
    app.use('/api/puzzle', puzzleRouter);
    app.use('/api/move', moveRouter);
    app.use('/api/state', stateRouter);

    // Reset all mocks
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('Puzzle Management Endpoints', () => {
    describe('POST /api/puzzle/create', () => {
      it('should create a new puzzle successfully', async () => {
        const createRequest: CreatePuzzleRequest = {
          seed: {
            story: 'A mysterious locked room with three keys.',
            constraints: ['Only one key works', 'Keys cannot be combined'],
            winCondition: 'Identify which key opens the door and explain why',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
        };

        // Mock Redis operations
        mockRedis.set.mockResolvedValue('OK');

        const response = await request(app)
          .post('/api/puzzle/create')
          .send(createRequest)
          .expect(201);

        expect(response.body.status).toBe('success');
        expect(response.body.data).toHaveProperty('id');
        expect(response.body.data.postId).toBe('test_post_123');
        expect(response.body.data.seed).toEqual(createRequest.seed);
        expect(response.body.data.config).toEqual(createRequest.config);
        expect(response.body.data.status).toBe('active');

        // Verify Redis calls
        expect(mockRedis.set).toHaveBeenCalledTimes(2); // puzzle + state
      });

      it('should reject puzzle creation with missing postId', async () => {
        // Mock missing postId
        vi.mocked(mockContext).postId = '';

        const createRequest: CreatePuzzleRequest = {
          seed: {
            story: 'Test story',
            constraints: ['Test constraint'],
            winCondition: 'Test win condition',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
        };

        const response = await request(app)
          .post('/api/puzzle/create')
          .send(createRequest)
          .expect(400);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('MISSING_POST_ID');
      });

      it('should reject puzzle creation with invalid request body', async () => {
        const response = await request(app)
          .post('/api/puzzle/create')
          .send({})
          .expect(400);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('INVALID_REQUEST');
      });

      it('should handle Redis save failures', async () => {
        const createRequest: CreatePuzzleRequest = {
          seed: {
            story: 'Test story',
            constraints: ['Test constraint'],
            winCondition: 'Test win condition',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
        };

        // Mock Redis failure
        mockRedis.set.mockRejectedValue(new Error('Redis connection failed'));

        const response = await request(app)
          .post('/api/puzzle/create')
          .send(createRequest)
          .expect(500);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('INTERNAL_ERROR');
      });
    });

    describe('GET /api/puzzle/:id', () => {
      it('should retrieve existing puzzle successfully', async () => {
        const mockPuzzle: Puzzle = {
          id: 'puzzle_123',
          postId: 'test_post_123',
          seed: {
            story: 'Test story',
            constraints: ['Test constraint'],
            winCondition: 'Test win condition',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
          status: 'active',
          createdAt: new Date('2024-01-01T00:00:00Z'),
        };

        mockRedis.get.mockResolvedValue(JSON.stringify(mockPuzzle));

        const response = await request(app)
          .get('/api/puzzle/puzzle_123')
          .expect(200);

        expect(response.body.status).toBe('success');
        expect(response.body.data.id).toBe('puzzle_123');
        expect(response.body.data.seed).toEqual(mockPuzzle.seed);
        expect(mockRedis.get).toHaveBeenCalledWith('puzzle:puzzle_123');
      });

      it('should return 404 for non-existent puzzle', async () => {
        mockRedis.get.mockResolvedValue(null);

        const response = await request(app)
          .get('/api/puzzle/nonexistent')
          .expect(404);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('PUZZLE_NOT_FOUND');
      });

      it('should handle corrupted puzzle data', async () => {
        mockRedis.get.mockResolvedValue('invalid json');

        const response = await request(app)
          .get('/api/puzzle/puzzle_123')
          .expect(500);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('DATA_CORRUPTION');
      });
    });

    describe('PUT /api/puzzle/:id/config', () => {
      it('should update puzzle configuration successfully', async () => {
        const mockPuzzle: Puzzle = {
          id: 'puzzle_123',
          postId: 'test_post_123',
          seed: {
            story: 'Test story',
            constraints: ['Test constraint'],
            winCondition: 'Test win condition',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
          status: 'active',
          createdAt: new Date('2024-01-01T00:00:00Z'),
        };

        const updateRequest = {
          config: {
            upvoteThreshold: 10,
            timeWindow: 72,
            allowBranching: false,
          },
        };

        mockRedis.get.mockResolvedValue(JSON.stringify(mockPuzzle));
        mockRedis.set.mockResolvedValue('OK');

        const response = await request(app)
          .put('/api/puzzle/puzzle_123/config')
          .send(updateRequest)
          .expect(200);

        expect(response.body.status).toBe('success');
        expect(response.body.data.config.upvoteThreshold).toBe(10);
        expect(response.body.data.config.timeWindow).toBe(72);
        expect(response.body.data.config.allowBranching).toBe(false);
      });

      it('should reject config update for non-existent puzzle', async () => {
        mockRedis.get.mockResolvedValue(null);

        const updateRequest = {
          config: {
            upvoteThreshold: 10,
            timeWindow: 72,
            allowBranching: false,
          },
        };

        const response = await request(app)
          .put('/api/puzzle/nonexistent/config')
          .send(updateRequest)
          .expect(404);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('PUZZLE_NOT_FOUND');
      });
    });
  });

  describe('Move Operation Endpoints', () => {
    describe('POST /api/move/submit', () => {
      it('should submit a valid move successfully', async () => {
        const mockPuzzle: Puzzle = {
          id: 'puzzle_123',
          postId: 'test_post_123',
          seed: {
            story: 'Test story',
            constraints: ['Test constraint'],
            winCondition: 'Test win condition',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
          status: 'active',
          createdAt: new Date('2024-01-01T00:00:00Z'),
        };

        const mockState: PuzzleState = {
          puzzleId: 'puzzle_123',
          acceptedMoves: [],
          branches: [],
          currentLogicalState: [],
          remainingGoals: ['Identify the correct key'],
          isSolved: false,
        };

        const submitRequest: SubmitMoveRequest = {
          puzzleId: 'puzzle_123',
          claim: 'The red key is the correct one',
          reason: 'It has scratches that match the lock mechanism',
          respondsTo: 'root',
        };

        mockRedis.get
          .mockResolvedValueOnce(JSON.stringify(mockPuzzle)) // puzzle lookup
          .mockResolvedValueOnce(JSON.stringify(mockState)); // state lookup

        mockRedis.set.mockResolvedValue('OK');

        const response = await request(app)
          .post('/api/move/submit')
          .send(submitRequest)
          .expect(201);

        expect(response.body.status).toBe('success');
        expect(response.body.data).toHaveProperty('id');
        expect(response.body.data.claim).toBe(submitRequest.claim);
        expect(response.body.data.reason).toBe(submitRequest.reason);
        expect(response.body.data.status).toBe('pending');
        expect(response.body.data.author).toBe('test_user_456');
      });

      it('should reject move submission without authentication', async () => {
        // Mock missing userId
        vi.mocked(mockContext).userId = '';

        const submitRequest: SubmitMoveRequest = {
          puzzleId: 'puzzle_123',
          claim: 'Test claim',
          reason: 'Test reason',
          respondsTo: 'root',
        };

        const response = await request(app)
          .post('/api/move/submit')
          .send(submitRequest)
          .expect(401);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('UNAUTHORIZED');
      });

      it('should reject move submission with invalid request body', async () => {
        const response = await request(app)
          .post('/api/move/submit')
          .send({})
          .expect(400);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('INVALID_REQUEST');
      });

      it('should reject move submission for inactive puzzle', async () => {
        const mockPuzzle: Puzzle = {
          id: 'puzzle_123',
          postId: 'test_post_123',
          seed: {
            story: 'Test story',
            constraints: ['Test constraint'],
            winCondition: 'Test win condition',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
          status: 'solved',
          createdAt: new Date('2024-01-01T00:00:00Z'),
          solvedAt: new Date('2024-01-02T00:00:00Z'),
        };

        const submitRequest: SubmitMoveRequest = {
          puzzleId: 'puzzle_123',
          claim: 'Test claim',
          reason: 'Test reason',
          respondsTo: 'root',
        };

        mockRedis.get.mockResolvedValue(JSON.stringify(mockPuzzle));

        const response = await request(app)
          .post('/api/move/submit')
          .send(submitRequest)
          .expect(400);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('PUZZLE_INACTIVE');
      });
    });

    describe('GET /api/move/:id/validate', () => {
      it('should validate existing move successfully', async () => {
        const mockMove: Move = {
          id: 'move_123',
          puzzleId: 'puzzle_123',
          moveNumber: 1,
          claim: 'The red key is correct',
          reason: 'It matches the lock',
          respondsTo: 'root',
          author: 'test_user_456',
          submittedAt: new Date('2024-01-01T00:00:00Z'),
          status: 'pending',
          votes: { upvotes: 0, downvotes: 0 },
        };

        const mockPuzzle: Puzzle = {
          id: 'puzzle_123',
          postId: 'test_post_123',
          seed: {
            story: 'Test story',
            constraints: ['Test constraint'],
            winCondition: 'Test win condition',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
          status: 'active',
          createdAt: new Date('2024-01-01T00:00:00Z'),
        };

        const mockState: PuzzleState = {
          puzzleId: 'puzzle_123',
          acceptedMoves: [],
          branches: [],
          currentLogicalState: [],
          remainingGoals: ['Identify the correct key'],
          isSolved: false,
        };

        mockRedis.get
          .mockResolvedValueOnce(JSON.stringify(mockMove)) // move lookup
          .mockResolvedValueOnce(JSON.stringify(mockPuzzle)) // puzzle lookup
          .mockResolvedValueOnce(JSON.stringify(mockState)); // state lookup

        const response = await request(app)
          .get('/api/move/move_123/validate')
          .expect(200);

        expect(response.body.status).toBe('success');
        expect(response.body.data).toHaveProperty('isValid');
        expect(response.body.data).toHaveProperty('errors');
        expect(response.body.data).toHaveProperty('warnings');
      });

      it('should return 404 for non-existent move', async () => {
        mockRedis.get.mockResolvedValue(null);

        const response = await request(app)
          .get('/api/move/nonexistent/validate')
          .expect(404);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('MOVE_NOT_FOUND');
      });
    });

    describe('POST /api/move/:id/challenge', () => {
      it('should challenge a move successfully', async () => {
        const mockMove: Move = {
          id: 'move_123',
          puzzleId: 'puzzle_123',
          moveNumber: 1,
          claim: 'The red key is correct',
          reason: 'It matches the lock',
          respondsTo: 'root',
          author: 'other_user_789',
          submittedAt: new Date('2024-01-01T00:00:00Z'),
          status: 'accepted',
          votes: { upvotes: 10, downvotes: 0 },
        };

        const challengeRequest = {
          reason: 'The reasoning is flawed',
          contradiction: 'The red key actually has different scratches',
        };

        mockRedis.get.mockResolvedValue(JSON.stringify(mockMove));
        mockRedis.set.mockResolvedValue('OK');

        const response = await request(app)
          .post('/api/move/move_123/challenge')
          .send(challengeRequest)
          .expect(201);

        expect(response.body.status).toBe('success');
        expect(response.body.data).toHaveProperty('challengeId');
        expect(response.body.data.status).toBe('submitted');
      });

      it('should reject challenge without authentication', async () => {
        // Mock missing userId
        vi.mocked(mockContext).userId = '';

        const challengeRequest = {
          reason: 'Test reason',
          contradiction: 'Test contradiction',
        };

        const response = await request(app)
          .post('/api/move/move_123/challenge')
          .send(challengeRequest)
          .expect(401);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('UNAUTHORIZED');
      });

      it('should reject challenge of own move', async () => {
        const mockMove: Move = {
          id: 'move_123',
          puzzleId: 'puzzle_123',
          moveNumber: 1,
          claim: 'The red key is correct',
          reason: 'It matches the lock',
          respondsTo: 'root',
          author: 'test_user_456', // Same as context userId
          submittedAt: new Date('2024-01-01T00:00:00Z'),
          status: 'accepted',
          votes: { upvotes: 10, downvotes: 0 },
        };

        const challengeRequest = {
          reason: 'Test reason',
          contradiction: 'Test contradiction',
        };

        mockRedis.get.mockResolvedValue(JSON.stringify(mockMove));

        const response = await request(app)
          .post('/api/move/move_123/challenge')
          .send(challengeRequest)
          .expect(400);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('CANNOT_CHALLENGE_OWN_MOVE');
      });
    });

    describe('GET /api/moves/:puzzleId', () => {
      it('should retrieve all moves for a puzzle', async () => {
        const mockPuzzle: Puzzle = {
          id: 'puzzle_123',
          postId: 'test_post_123',
          seed: {
            story: 'Test story',
            constraints: ['Test constraint'],
            winCondition: 'Test win condition',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
          status: 'active',
          createdAt: new Date('2024-01-01T00:00:00Z'),
        };

        const mockMoves: Move[] = [
          {
            id: 'move_1',
            puzzleId: 'puzzle_123',
            moveNumber: 1,
            claim: 'First claim',
            reason: 'First reason',
            respondsTo: 'root',
            author: 'user_1',
            submittedAt: new Date('2024-01-01T01:00:00Z'),
            status: 'accepted',
            votes: { upvotes: 5, downvotes: 0 },
          },
          {
            id: 'move_2',
            puzzleId: 'puzzle_123',
            moveNumber: 2,
            claim: 'Second claim',
            reason: 'Second reason',
            respondsTo: 'move_1',
            author: 'user_2',
            submittedAt: new Date('2024-01-01T02:00:00Z'),
            status: 'accepted',
            votes: { upvotes: 3, downvotes: 0 },
          },
        ];

        const mockState: PuzzleState = {
          puzzleId: 'puzzle_123',
          acceptedMoves: mockMoves,
          branches: [],
          currentLogicalState: [],
          remainingGoals: [],
          isSolved: false,
        };

        mockRedis.get
          .mockResolvedValueOnce(JSON.stringify(mockPuzzle)) // puzzle lookup
          .mockResolvedValueOnce(JSON.stringify(mockState)); // state lookup

        const response = await request(app)
          .get('/api/moves/puzzle_123')
          .expect(200);

        expect(response.body.status).toBe('success');
        expect(response.body.data).toHaveLength(2);
        expect(response.body.data[0].id).toBe('move_1');
        expect(response.body.data[1].id).toBe('move_2');
      });

      it('should return 404 for non-existent puzzle', async () => {
        mockRedis.get.mockResolvedValue(null);

        const response = await request(app)
          .get('/api/moves/nonexistent')
          .expect(404);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('PUZZLE_NOT_FOUND');
      });
    });
  });

  describe('Game State Endpoints', () => {
    describe('GET /api/state/:puzzleId', () => {
      it('should retrieve puzzle state successfully', async () => {
        const mockPuzzle: Puzzle = {
          id: 'puzzle_123',
          postId: 'test_post_123',
          seed: {
            story: 'Test story',
            constraints: ['Test constraint'],
            winCondition: 'Test win condition',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
          status: 'active',
          createdAt: new Date('2024-01-01T00:00:00Z'),
        };

        const mockState: PuzzleState = {
          puzzleId: 'puzzle_123',
          acceptedMoves: [],
          branches: [],
          currentLogicalState: ['Initial state'],
          remainingGoals: ['Find the solution'],
          isSolved: false,
        };

        mockRedis.get
          .mockResolvedValueOnce(JSON.stringify(mockPuzzle)) // puzzle lookup
          .mockResolvedValueOnce(JSON.stringify(mockState)); // state lookup

        const response = await request(app)
          .get('/api/state/puzzle_123')
          .expect(200);

        expect(response.body.status).toBe('success');
        expect(response.body.data.puzzleId).toBe('puzzle_123');
        expect(response.body.data.currentLogicalState).toEqual(['Initial state']);
        expect(response.body.data.isSolved).toBe(false);
      });

      it('should return 404 for non-existent puzzle', async () => {
        mockRedis.get.mockResolvedValue(null);

        const response = await request(app)
          .get('/api/state/nonexistent')
          .expect(404);

        expect(response.body.status).toBe('error');
        expect(response.body.error.code).toBe('PUZZLE_NOT_FOUND');
      });
    });

    describe('GET /api/tree/:puzzleId', () => {
      it('should retrieve logical tree structure', async () => {
        const mockPuzzle: Puzzle = {
          id: 'puzzle_123',
          postId: 'test_post_123',
          seed: {
            story: 'Test story',
            constraints: ['Test constraint'],
            winCondition: 'Test win condition',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
          status: 'active',
          createdAt: new Date('2024-01-01T00:00:00Z'),
        };

        const mockState: PuzzleState = {
          puzzleId: 'puzzle_123',
          acceptedMoves: [],
          branches: [],
          currentLogicalState: [],
          remainingGoals: [],
          isSolved: false,
        };

        mockRedis.get
          .mockResolvedValueOnce(JSON.stringify(mockPuzzle)) // puzzle lookup
          .mockResolvedValueOnce(JSON.stringify(mockState)); // state lookup

        const response = await request(app)
          .get('/api/tree/puzzle_123')
          .expect(200);

        expect(response.body.status).toBe('success');
        expect(response.body.data).toHaveProperty('puzzle');
        expect(response.body.data).toHaveProperty('tree');
        expect(response.body.data).toHaveProperty('branches');
        expect(response.body.data.puzzle.id).toBe('puzzle_123');
      });
    });

    describe('POST /api/solution/:puzzleId/validate', () => {
      it('should validate a correct solution', async () => {
        const mockPuzzle: Puzzle = {
          id: 'puzzle_123',
          postId: 'test_post_123',
          seed: {
            story: 'Test story',
            constraints: ['Test constraint'],
            winCondition: 'Identify the correct key',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
          status: 'active',
          createdAt: new Date('2024-01-01T00:00:00Z'),
        };

        const mockMove: Move = {
          id: 'move_123',
          puzzleId: 'puzzle_123',
          moveNumber: 1,
          claim: 'The red key is the correct one',
          reason: 'It matches the lock mechanism',
          respondsTo: 'root',
          author: 'test_user',
          submittedAt: new Date('2024-01-01T01:00:00Z'),
          status: 'accepted',
          votes: { upvotes: 10, downvotes: 0 },
        };

        const mockState: PuzzleState = {
          puzzleId: 'puzzle_123',
          acceptedMoves: [mockMove],
          branches: [],
          currentLogicalState: [],
          remainingGoals: [],
          isSolved: false,
        };

        const solutionRequest: ValidateSolutionRequest = {
          solutionClaim: 'The red key opens the door',
          solutionPath: ['move_123'],
        };

        mockRedis.get
          .mockResolvedValueOnce(JSON.stringify(mockPuzzle)) // puzzle lookup
          .mockResolvedValueOnce(JSON.stringify(mockState)); // state lookup

        mockRedis.set.mockResolvedValue('OK'); // For updating solved puzzle

        const response = await request(app)
          .post('/api/solution/puzzle_123/validate')
          .send(solutionRequest)
          .expect(200);

        expect(response.body.status).toBe('success');
        expect(response.body.data).toHaveProperty('isValid');
        expect(response.body.data).toHaveProperty('satisfiesWinCondition');
        expect(response.body.data).toHaveProperty('completeSolutionPath');
      });

      it('should reject solution with invalid path', async () => {
        const mockPuzzle: Puzzle = {
          id: 'puzzle_123',
          postId: 'test_post_123',
          seed: {
            story: 'Test story',
            constraints: ['Test constraint'],
            winCondition: 'Test win condition',
          },
          config: {
            upvoteThreshold: 5,
            timeWindow: 48,
            allowBranching: true,
          },
          status: 'active',
          createdAt: new Date('2024-01-01T00:00:00Z'),
        };

        const mockState: PuzzleState = {
          puzzleId: 'puzzle_123',
          acceptedMoves: [],
          branches: [],
          currentLogicalState: [],
          remainingGoals: [],
          isSolved: false,
        };

        const solutionRequest: ValidateSolutionRequest = {
          solutionClaim: 'Invalid solution',
          solutionPath: ['nonexistent_move'],
        };

        mockRedis.get
          .mockResolvedValueOnce(JSON.stringify(mockPuzzle)) // puzzle lookup
          .mockResolvedValueOnce(JSON.stringify(mockState)); // state lookup

        const response = await request(app)
          .post('/api/solution/puzzle_123/validate')
          .send(solutionRequest)
          .expect(400);

        expect(response.body.status).toBe('error');
        expec