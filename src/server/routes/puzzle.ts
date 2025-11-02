/**
 * Puzzle management API endpoints
 * Handles puzzle creation, retrieval, and configuration updates
 */

import express from 'express';
import { redis, context } from '@devvit/web/server';
import { PuzzleEngine } from '../core/puzzle-engine.js';
import { PuzzleStateManager } from '../core/puzzle-state-manager.js';
import { ApiError, ErrorLogger, asyncHandler } from '../middleware/errorHandler.js';
import { OperationMonitor } from '../core/operation-monitor.js';
import {
  CreatePuzzleRequest,
  CreatePuzzleResponse,
  GetPuzzleResponse,
  UpdatePuzzleConfigRequest,
  UpdatePuzzleConfigResponse,
  GetAllPuzzlesResponse,
  UpdatePuzzleStatusRequest,
  UpdatePuzzleStatusResponse,
  ValidateSolutionRequest,
  ValidateSolutionResponse,
} from '../../shared/types/api.js';
import { Puzzle, PuzzleStatus } from '../../shared/types/models.js';

const router = express.Router();

/**
 * POST /api/puzzle/create
 * Creates a new puzzle with validation and monitoring
 */
router.post<{}, CreatePuzzleResponse, CreatePuzzleRequest>(
  '/create',
  asyncHandler(async (req, res): Promise<void> => {
    const { postId } = context;

    if (!postId) {
      throw ApiError.validation(
        'postId is required but missing from context',
        'MISSING_POST_ID' as any
      );
    }

    // Validate request body
    if (!req.body || !req.body.seed || !req.body.config) {
      throw ApiError.validation(
        'Request body must include seed and config',
        'INVALID_REQUEST_BODY' as any,
        { received: req.body }
      );
    }

    ErrorLogger.info('Creating new puzzle', { postId, request: req.body });

    // Create puzzle with monitoring
    const { puzzle, validation } = PuzzleEngine.createPuzzle(postId, req.body, redis);

    if (!puzzle) {
      throw ApiError.validation('Puzzle validation failed', 'PUZZLE_VALIDATION_FAILED' as any, {
        seedErrors: validation.seedErrors,
        configErrors: validation.configErrors,
      });
    }

    // Store puzzle in Redis
    await redis.set(`puzzle:${puzzle.id}`, JSON.stringify(puzzle));

    // Initialize puzzle state
    const { success } = await PuzzleStateManager.initializePuzzleState(puzzle.id, redis);

    if (!success) {
      // Clean up puzzle if state initialization failed
      await redis.del(`puzzle:${puzzle.id}`);
      throw new ApiError('Failed to initialize puzzle state', 500, 'STATE_INITIALIZATION_FAILED');
    }

    ErrorLogger.info('Puzzle created successfully', {
      puzzleId: puzzle.id,
      postId,
    });

    res.status(201).json({
      status: 'success',
      data: puzzle,
    });
  })
);

/**
 * GET /api/puzzle/:id
 * Retrieves puzzle state and information
 */
router.get<{ id: string }, GetPuzzleResponse>('/:id', async (req, res): Promise<void> => {
  try {
    const puzzleId = req.params.id;

    if (!puzzleId) {
      res.status(400).json({
        status: 'error',
        error: {
          code: 'MISSING_PUZZLE_ID',
          message: 'Puzzle ID is required',
        },
      });
      return;
    }

    // Retrieve puzzle from Redis
    const puzzleKey = `puzzle:${puzzleId}`;
    const puzzleData = await redis.get(puzzleKey);

    if (!puzzleData) {
      res.status(404).json({
        status: 'error',
        error: {
          code: 'PUZZLE_NOT_FOUND',
          message: `Puzzle with ID ${puzzleId} not found`,
        },
      });
      return;
    }

    try {
      const puzzle: Puzzle = JSON.parse(puzzleData);

      // Convert date strings back to Date objects
      puzzle.createdAt = new Date(puzzle.createdAt);
      if (puzzle.solvedAt) {
        puzzle.solvedAt = new Date(puzzle.solvedAt);
      }

      res.json({
        status: 'success',
        data: puzzle,
      });
    } catch (parseError) {
      res.status(500).json({
        status: 'error',
        error: {
          code: 'DATA_CORRUPTION',
          message: 'Puzzle data is corrupted',
          details: { error: parseError instanceof Error ? parseError.message : 'Parse error' },
        },
      });
    }
  } catch (error) {
    console.error('Error retrieving puzzle:', error);
    res.status(500).json({
      status: 'error',
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to retrieve puzzle',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      },
    });
  }
});

/**
 * PUT /api/puzzle/:id/config
 * Updates puzzle configuration
 */
router.put<{ id: string }, UpdatePuzzleConfigResponse, UpdatePuzzleConfigRequest>(
  '/:id/config',
  async (req, res): Promise<void> => {
    try {
      const puzzleId = req.params.id;

      if (!puzzleId) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'MISSING_PUZZLE_ID',
            message: 'Puzzle ID is required',
          },
        });
        return;
      }

      if (!req.body || !req.body.config) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'INVALID_REQUEST',
            message: 'Request must include config object',
          },
        });
        return;
      }

      // Retrieve existing puzzle
      const puzzleKey = `puzzle:${puzzleId}`;
      const puzzleData = await redis.get(puzzleKey);

      if (!puzzleData) {
        res.status(404).json({
          status: 'error',
          error: {
            code: 'PUZZLE_NOT_FOUND',
            message: `Puzzle with ID ${puzzleId} not found`,
          },
        });
        return;
      }

      let puzzle: Puzzle;
      try {
        puzzle = JSON.parse(puzzleData);
        puzzle.createdAt = new Date(puzzle.createdAt);
        if (puzzle.solvedAt) {
          puzzle.solvedAt = new Date(puzzle.solvedAt);
        }
      } catch (parseError) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'DATA_CORRUPTION',
            message: 'Puzzle data is corrupted',
          },
        });
        return;
      }

      // Update puzzle configuration using engine
      const { updatedPuzzle, validation } = PuzzleEngine.updatePuzzleConfig(
        puzzle,
        req.body.config
      );

      if (!updatedPuzzle || !validation.isValid) {
        res.status(400).json({
          status: 'error',
          error: {
            code: validation.errorCode || 'VALIDATION_FAILED',
            message: validation.message || 'Configuration update failed',
            ...(validation.details && { details: validation.details }),
          },
        });
        return;
      }

      // Save updated puzzle to Redis
      await redis.set(puzzleKey, JSON.stringify(updatedPuzzle));

      res.json({
        status: 'success',
        data: updatedPuzzle,
      });
    } catch (error) {
      console.error('Error updating puzzle config:', error);
      res.status(500).json({
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to update puzzle configuration',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      });
    }
  }
);

/**
 * GET /api/puzzle/list
 * Retrieves all puzzles with optional filtering
 */
router.get<{}, GetAllPuzzlesResponse>('/list', async (req, res): Promise<void> => {
  try {
    const { status, limit = '50', offset = '0' } = req.query;

    // Get puzzle IDs from index (we'll need to maintain an index)
    const puzzleIdsData = await redis.get('puzzles:all');
    const puzzleIds: string[] = puzzleIdsData ? JSON.parse(puzzleIdsData) : [];

    if (puzzleIds.length === 0) {
      res.json({
        status: 'success',
        data: {
          puzzles: [],
          total: 0,
          hasMore: false,
        },
      });
      return;
    }

    // Retrieve all puzzles
    const puzzleDataArray = await Promise.all(puzzleIds.map((id) => redis.get(`puzzle:${id}`)));

    const puzzles: Puzzle[] = [];

    for (const puzzleData of puzzleDataArray) {
      if (puzzleData) {
        try {
          const puzzle: Puzzle = JSON.parse(puzzleData);
          puzzle.createdAt = new Date(puzzle.createdAt);
          if (puzzle.solvedAt) {
            puzzle.solvedAt = new Date(puzzle.solvedAt);
          }

          // Apply status filter if provided
          if (!status || puzzle.status === status) {
            puzzles.push(puzzle);
          }
        } catch (parseError) {
          console.error('Failed to parse puzzle data:', parseError);
        }
      }
    }

    // Sort by creation date (newest first)
    puzzles.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    // Apply pagination
    const limitNum = parseInt(limit as string, 10);
    const offsetNum = parseInt(offset as string, 10);
    const paginatedPuzzles = puzzles.slice(offsetNum, offsetNum + limitNum);
    const hasMore = offsetNum + limitNum < puzzles.length;

    res.json({
      status: 'success',
      data: {
        puzzles: paginatedPuzzles,
        total: puzzles.length,
        hasMore,
      },
    });
  } catch (error) {
    console.error('Error retrieving puzzles:', error);
    res.status(500).json({
      status: 'error',
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to retrieve puzzles',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      },
    });
  }
});

/**
 * PUT /api/puzzle/:id/status
 * Updates puzzle status (active/solved/abandoned)
 */
router.put<{ id: string }, UpdatePuzzleStatusResponse, UpdatePuzzleStatusRequest>(
  '/:id/status',
  async (req, res): Promise<void> => {
    try {
      const puzzleId = req.params.id;
      const { status } = req.body;

      if (!puzzleId) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'MISSING_PUZZLE_ID',
            message: 'Puzzle ID is required',
          },
        });
        return;
      }

      if (!status || !['active', 'solved', 'abandoned'].includes(status)) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'INVALID_STATUS',
            message: 'Status must be one of: active, solved, abandoned',
          },
        });
        return;
      }

      // Retrieve existing puzzle
      const puzzleKey = `puzzle:${puzzleId}`;
      const puzzleData = await redis.get(puzzleKey);

      if (!puzzleData) {
        res.status(404).json({
          status: 'error',
          error: {
            code: 'PUZZLE_NOT_FOUND',
            message: `Puzzle with ID ${puzzleId} not found`,
          },
        });
        return;
      }

      let puzzle: Puzzle;
      try {
        puzzle = JSON.parse(puzzleData);
        puzzle.createdAt = new Date(puzzle.createdAt);
        if (puzzle.solvedAt) {
          puzzle.solvedAt = new Date(puzzle.solvedAt);
        }
      } catch (parseError) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'DATA_CORRUPTION',
            message: 'Puzzle data is corrupted',
          },
        });
        return;
      }

      // Update puzzle status
      const previousStatus = puzzle.status;
      puzzle.status = status as PuzzleStatus;

      // Set solved date if status is being changed to solved
      if (status === 'solved' && previousStatus !== 'solved') {
        puzzle.solvedAt = new Date();
      }

      // Clear solved date if status is being changed from solved
      if (status !== 'solved' && previousStatus === 'solved') {
        delete puzzle.solvedAt;
      }

      // Save updated puzzle to Redis
      await redis.set(puzzleKey, JSON.stringify(puzzle));

      res.json({
        status: 'success',
        data: puzzle,
      });
    } catch (error) {
      console.error('Error updating puzzle status:', error);
      res.status(500).json({
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to update puzzle status',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      });
    }
  }
);

/**
 * POST /api/puzzle/:id/validate-solution
 * Validates a proposed solution for moderator review
 */
router.post<{ id: string }, ValidateSolutionResponse, ValidateSolutionRequest>(
  '/:id/validate-solution',
  async (req, res): Promise<void> => {
    try {
      const puzzleId = req.params.id;
      const { solutionClaim, solutionPath } = req.body;

      if (!puzzleId) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'MISSING_PUZZLE_ID',
            message: 'Puzzle ID is required',
          },
        });
        return;
      }

      if (!solutionClaim || !solutionPath || !Array.isArray(solutionPath)) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'INVALID_REQUEST',
            message: 'Request must include solutionClaim and solutionPath array',
          },
        });
        return;
      }

      // Retrieve puzzle
      const puzzleKey = `puzzle:${puzzleId}`;
      const puzzleData = await redis.get(puzzleKey);

      if (!puzzleData) {
        res.status(404).json({
          status: 'error',
          error: {
            code: 'PUZZLE_NOT_FOUND',
            message: `Puzzle with ID ${puzzleId} not found`,
          },
        });
        return;
      }

      let puzzle: Puzzle;
      try {
        puzzle = JSON.parse(puzzleData);
        puzzle.createdAt = new Date(puzzle.createdAt);
        if (puzzle.solvedAt) {
          puzzle.solvedAt = new Date(puzzle.solvedAt);
        }
      } catch (parseError) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'DATA_CORRUPTION',
            message: 'Puzzle data is corrupted',
          },
        });
        return;
      }

      // Retrieve moves for the solution path
      const movePromises = solutionPath.map(async (moveId) => {
        const moveData = await redis.get(`move:${moveId}`);
        if (moveData) {
          try {
            const move = JSON.parse(moveData);
            move.submittedAt = new Date(move.submittedAt);
            return move;
          } catch (parseError) {
            return null;
          }
        }
        return null;
      });

      const moves = await Promise.all(movePromises);
      const validMoves = moves.filter((move) => move !== null);

      if (validMoves.length !== solutionPath.length) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'INVALID_SOLUTION_PATH',
            message: 'Some moves in the solution path could not be found',
          },
        });
        return;
      }

      // Use puzzle engine to validate the solution
      const validation = PuzzleEngine.validateSolution(puzzle, solutionClaim, validMoves);

      res.json({
        status: 'success',
        data: {
          isValid: validation.isValid,
          satisfiesWinCondition: validation.satisfiesWinCondition,
          completeSolutionPath: validMoves,
          ...(validation.errors && { errors: validation.errors }),
        },
      });
    } catch (error) {
      console.error('Error validating solution:', error);
      res.status(500).json({
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to validate solution',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      });
    }
  }
);

/**
 * POST /api/puzzle/:id/archive
 * Archives a completed puzzle with statistics
 */
router.post<{ id: string }>('/:id/archive', async (req, res): Promise<void> => {
  try {
    const puzzleId = req.params.id;
    const { solvedAt, solutionPath, statistics, archivedAt } = req.body;

    if (!puzzleId) {
      res.status(400).json({
        status: 'error',
        error: {
          code: 'MISSING_PUZZLE_ID',
          message: 'Puzzle ID is required',
        },
      });
      return;
    }

    // Retrieve puzzle to verify it exists and is solved
    const puzzleKey = `puzzle:${puzzleId}`;
    const puzzleData = await redis.get(puzzleKey);

    if (!puzzleData) {
      res.status(404).json({
        status: 'error',
        error: {
          code: 'PUZZLE_NOT_FOUND',
          message: `Puzzle with ID ${puzzleId} not found`,
        },
      });
      return;
    }

    let puzzle: Puzzle;
    try {
      puzzle = JSON.parse(puzzleData);
      puzzle.createdAt = new Date(puzzle.createdAt);
      if (puzzle.solvedAt) {
        puzzle.solvedAt = new Date(puzzle.solvedAt);
      }
    } catch (parseError) {
      res.status(500).json({
        status: 'error',
        error: {
          code: 'DATA_CORRUPTION',
          message: 'Puzzle data is corrupted',
        },
      });
      return;
    }

    // Verify puzzle is solved
    if (puzzle.status !== 'solved') {
      res.status(400).json({
        status: 'error',
        error: {
          code: 'PUZZLE_NOT_SOLVED',
          message: 'Only solved puzzles can be archived',
        },
      });
      return;
    }

    // Create archive record
    const archiveRecord = {
      puzzleId,
      puzzle: {
        id: puzzle.id,
        postId: puzzle.postId,
        seed: puzzle.seed,
        config: puzzle.config,
        status: puzzle.status,
        createdAt: puzzle.createdAt,
        solvedAt: puzzle.solvedAt || new Date(solvedAt),
      },
      solutionPath: solutionPath || [],
      statistics: statistics || {
        totalMoves: 0,
        solutionPathLength: 0,
        timeToSolution: 0,
        participantCount: 0,
        branchesExplored: 0,
        challengesResolved: 0,
      },
      archivedAt: new Date(archivedAt || new Date()),
    };

    // Save archive record
    const archiveKey = `puzzle:${puzzleId}:archive`;
    await redis.set(archiveKey, JSON.stringify(archiveRecord));

    // Add to archived puzzles index
    const archivedIdsData = await redis.get('puzzles:archived');
    const archivedIds: string[] = archivedIdsData ? JSON.parse(archivedIdsData) : [];
    if (!archivedIds.includes(puzzleId)) {
      archivedIds.push(puzzleId);
      await redis.set('puzzles:archived', JSON.stringify(archivedIds));
    }

    // Remove from active puzzles index if present
    const activeIdsData = await redis.get('puzzles:active');
    const activeIds: string[] = activeIdsData ? JSON.parse(activeIdsData) : [];
    const activeIndex = activeIds.indexOf(puzzleId);
    if (activeIndex > -1) {
      activeIds.splice(activeIndex, 1);
      await redis.set('puzzles:active', JSON.stringify(activeIds));
    }

    res.json({
      status: 'success',
      data: {
        message: 'Puzzle archived successfully',
        archiveId: puzzleId,
        archivedAt: archiveRecord.archivedAt,
      },
    });
  } catch (error) {
    console.error('Error archiving puzzle:', error);
    res.status(500).json({
      status: 'error',
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to archive puzzle',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      },
    });
  }
});

/**
 * GET /api/puzzle/:id/archive
 * Retrieves archived puzzle data
 */
router.get<{ id: string }>('/:id/archive', async (req, res): Promise<void> => {
  try {
    const puzzleId = req.params.id;

    if (!puzzleId) {
      res.status(400).json({
        status: 'error',
        error: {
          code: 'MISSING_PUZZLE_ID',
          message: 'Puzzle ID is required',
        },
      });
      return;
    }

    // Retrieve archive record
    const archiveKey = `puzzle:${puzzleId}:archive`;
    const archiveData = await redis.get(archiveKey);

    if (!archiveData) {
      res.status(404).json({
        status: 'error',
        error: {
          code: 'ARCHIVE_NOT_FOUND',
          message: `Archive for puzzle ${puzzleId} not found`,
        },
      });
      return;
    }

    try {
      const archiveRecord = JSON.parse(archiveData);

      // Convert date strings back to Date objects
      archiveRecord.puzzle.createdAt = new Date(archiveRecord.puzzle.createdAt);
      if (archiveRecord.puzzle.solvedAt) {
        archiveRecord.puzzle.solvedAt = new Date(archiveRecord.puzzle.solvedAt);
      }
      archiveRecord.archivedAt = new Date(archiveRecord.archivedAt);

      res.json({
        status: 'success',
        data: archiveRecord,
      });
    } catch (parseError) {
      res.status(500).json({
        status: 'error',
        error: {
          code: 'DATA_CORRUPTION',
          message: 'Archive data is corrupted',
        },
      });
    }
  } catch (error) {
    console.error('Error retrieving archive:', error);
    res.status(500).json({
      status: 'error',
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to retrieve archive',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      },
    });
  }
});

/**
 * GET /api/puzzle/archives/list
 * Retrieves list of archived puzzles
 */
router.get('/archives/list', async (req, res): Promise<void> => {
  try {
    const { limit = '20', offset = '0' } = req.query;

    // Get archived puzzle IDs
    const archivedIdsData = await redis.get('puzzles:archived');
    const archivedPuzzleIds: string[] = archivedIdsData ? JSON.parse(archivedIdsData) : [];

    if (archivedPuzzleIds.length === 0) {
      res.json({
        status: 'success',
        data: {
          archives: [],
          total: 0,
          hasMore: false,
        },
      });
      return;
    }

    // Retrieve archive records
    const archivePromises = archivedPuzzleIds.map(async (puzzleId: string) => {
      const archiveKey = `puzzle:${puzzleId}:archive`;
      const archiveData = await redis.get(archiveKey);
      if (archiveData) {
        try {
          const archiveRecord = JSON.parse(archiveData);
          archiveRecord.puzzle.createdAt = new Date(archiveRecord.puzzle.createdAt);
          if (archiveRecord.puzzle.solvedAt) {
            archiveRecord.puzzle.solvedAt = new Date(archiveRecord.puzzle.solvedAt);
          }
          archiveRecord.archivedAt = new Date(archiveRecord.archivedAt);
          return archiveRecord;
        } catch (parseError) {
          console.error('Failed to parse archive data:', parseError);
          return null;
        }
      }
      return null;
    });

    const archives = (await Promise.all(archivePromises)).filter(
      (archive: any) => archive !== null
    );

    // Sort by archived date (newest first)
    archives.sort((a: any, b: any) => b.archivedAt.getTime() - a.archivedAt.getTime());

    // Apply pagination
    const limitNum = parseInt(limit as string, 10);
    const offsetNum = parseInt(offset as string, 10);
    const paginatedArchives = archives.slice(offsetNum, offsetNum + limitNum);
    const hasMore = offsetNum + limitNum < archives.length;

    res.json({
      status: 'success',
      data: {
        archives: paginatedArchives,
        total: archives.length,
        hasMore,
      },
    });
  } catch (error) {
    console.error('Error retrieving archives:', error);
    res.status(500).json({
      status: 'error',
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to retrieve archives',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      },
    });
  }
});

export default router;
