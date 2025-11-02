/**
 * Solution validation and detection routes for the Collaborative Logic Puzzle game
 */

import express from 'express';
import { redis } from '@devvit/web/server';
import { SolutionDetector } from '../core/solution-detector.js';
import { PuzzleStateManager } from '../core/puzzle-state-manager.js';
import { StatisticsCalculator } from '../services/statistics-calculator.js';
import { ValidateSolutionRequest } from '../../shared/types/api.js';
import { Move } from '../../shared/types/models.js';

const router = express.Router();

/**
 * POST /api/solution/:puzzleId/validate
 * Validates a proposed solution against win conditions
 */
router.post<{ puzzleId: string }>('/:puzzleId/validate', async (req, res): Promise<void> => {
  try {
    const { puzzleId } = req.params;
    const request: ValidateSolutionRequest = {
      puzzleId,
      solutionClaim: req.body.solutionClaim,
      solutionPath: req.body.solutionPath,
    };

    // Get puzzle from Redis
    const puzzleData = await redis.get(`puzzle:${puzzleId}`);

    if (!puzzleData) {
      res.status(404).json({
        status: 'error',
        error: {
          code: 'PUZZLE_NOT_FOUND',
          message: 'Puzzle not found',
        },
      });
      return;
    }

    const puzzle = JSON.parse(puzzleData);
    const response = SolutionDetector.validateSolution(puzzle, request);

    if (response.status === 'error') {
      res.status(400).json(response);
      return;
    }

    res.json(response);
  } catch (error) {
    res.status(500).json({
      status: 'error',
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to validate solution',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      },
    });
  }
});

/**
 * GET /api/solution/:puzzleId/candidates
 * Gets potential solution candidates from current puzzle state
 */
router.get<{ puzzleId: string }>('/:puzzleId/candidates', async (req, res): Promise<void> => {
  try {
    const { puzzleId } = req.params;

    // Get puzzle and state
    const puzzleData = await redis.get(`puzzle:${puzzleId}`);
    if (!puzzleData) {
      res.status(404).json({
        status: 'error',
        error: {
          code: 'PUZZLE_NOT_FOUND',
          message: 'Puzzle not found',
        },
      });
      return;
    }

    const puzzle = JSON.parse(puzzleData);
    const { state } = await PuzzleStateManager.getPuzzleState(puzzleId, redis);

    if (!state) {
      res.status(404).json({
        status: 'error',
        error: {
          code: 'STATE_NOT_FOUND',
          message: 'Puzzle state not found',
        },
      });
      return;
    }

    const candidates = SolutionDetector.detectPotentialSolutions(puzzle, state);

    res.json({
      status: 'success',
      data: {
        candidates,
        totalCandidates: candidates.length,
        highConfidenceCandidates: candidates.filter((c) => c.confidence > 0.7).length,
      },
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to get solution candidates',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      },
    });
  }
});

/**
 * POST /api/solution/:puzzleId/confirm
 * Confirms a solution and marks puzzle as solved (moderator only)
 */
router.post<{ puzzleId: string }>('/:puzzleId/confirm', async (req, res): Promise<void> => {
  try {
    const { puzzleId } = req.params;
    const { solutionPath, moderatorNotes } = req.body;

    // Get puzzle
    const puzzleData = await redis.get(`puzzle:${puzzleId}`);
    if (!puzzleData) {
      res.status(404).json({
        status: 'error',
        error: {
          code: 'PUZZLE_NOT_FOUND',
          message: 'Puzzle not found',
        },
      });
      return;
    }

    const puzzle = JSON.parse(puzzleData);

    // Validate solution path
    if (!solutionPath || !Array.isArray(solutionPath) || solutionPath.length === 0) {
      res.status(400).json({
        status: 'error',
        error: {
          code: 'INVALID_SOLUTION_PATH',
          message: 'Valid solution path is required',
        },
      });
      return;
    }

    // Get moves for solution path (placeholder - would fetch from Redis)
    const solutionMoves: Move[] = []; // TODO: Implement move fetching

    // Mark puzzle as solved
    const result = await SolutionDetector.markPuzzleAsSolved(puzzle, solutionMoves, redis);

    if (!result.isValid) {
      res.status(400).json({
        status: 'error',
        error: {
          code: result.errorCode || 'SOLUTION_CONFIRMATION_FAILED',
          message: result.message,
        },
      });
      return;
    }

    // Get puzzle state for statistics calculation
    const { state } = await PuzzleStateManager.getPuzzleState(puzzleId, redis);

    // Calculate completion statistics
    let statistics = {
      totalMoves: 0,
      solutionPathLength: solutionMoves.length,
      timeToSolution: 0,
      participantCount: 0,
      branchesExplored: 0,
      challengesResolved: 0,
    };

    if (state) {
      const completionStats = StatisticsCalculator.calculateCompletionStatistics(
        puzzle,
        state,
        solutionMoves
      );
      statistics = {
        totalMoves: completionStats.totalMoves,
        solutionPathLength: completionStats.solutionPathLength,
        timeToSolution: completionStats.timeToSolution,
        participantCount: completionStats.participantCount,
        branchesExplored: completionStats.branchesExplored,
        challengesResolved: completionStats.challengesResolved,
      };
    }

    // Log moderator action
    const confirmationLog = {
      puzzleId,
      confirmedAt: new Date(),
      moderatorNotes: moderatorNotes || '',
      solutionPath,
      statistics,
    };

    await redis.set(`puzzle:${puzzleId}:solution_confirmation`, JSON.stringify(confirmationLog));

    res.json({
      status: 'success',
      data: {
        message: 'Solution confirmed and puzzle marked as solved',
        solvedAt: new Date(),
        solutionPath: solutionMoves,
        statistics,
        completionData: {
          puzzleId,
          solutionPath: solutionMoves,
          statistics,
          solvedAt: new Date(),
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to confirm solution',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      },
    });
  }
});

/**
 * GET /api/solution/:puzzleId/path/:moveId
 * Reconstructs solution path to a specific move
 */
router.get<{ puzzleId: string; moveId: string }>(
  '/:puzzleId/path/:moveId',
  async (req, res): Promise<void> => {
    try {
      const { puzzleId, moveId } = req.params;

      // Get puzzle and state
      const puzzleData = await redis.get(`puzzle:${puzzleId}`);
      if (!puzzleData) {
        res.status(404).json({
          status: 'error',
          error: {
            code: 'PUZZLE_NOT_FOUND',
            message: 'Puzzle not found',
          },
        });
        return;
      }

      const puzzle = JSON.parse(puzzleData);
      const { state } = await PuzzleStateManager.getPuzzleState(puzzleId, redis);

      if (!state) {
        res.status(404).json({
          status: 'error',
          error: {
            code: 'STATE_NOT_FOUND',
            message: 'Puzzle state not found',
          },
        });
        return;
      }

      const pathResult = SolutionDetector.reconstructSolutionPath(puzzle, state, moveId);

      res.json({
        status: 'success',
        data: {
          isComplete: pathResult.isComplete,
          path: pathResult.path,
          pathLength: pathResult.path.length,
          missingSteps: pathResult.missingSteps,
          logicalGaps: pathResult.logicalGaps,
        },
      });
    } catch (error) {
      res.status(500).json({
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to reconstruct solution path',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      });
    }
  }
);

/**
 * GET /api/solution/:puzzleId/review-status
 * Checks if a solution requires moderator review
 */
router.get<{ puzzleId: string }>('/:puzzleId/review-status', async (req, res): Promise<void> => {
  try {
    const { puzzleId } = req.params;
    const { solutionClaim, solutionPath } = req.query;

    if (!solutionClaim || !solutionPath) {
      res.status(400).json({
        status: 'error',
        error: {
          code: 'MISSING_PARAMETERS',
          message: 'Solution claim and path are required',
        },
      });
      return;
    }

    // Get puzzle
    const puzzleData = await redis.get(`puzzle:${puzzleId}`);
    if (!puzzleData) {
      res.status(404).json({
        status: 'error',
        error: {
          code: 'PUZZLE_NOT_FOUND',
          message: 'Puzzle not found',
        },
      });
      return;
    }

    const puzzle = JSON.parse(puzzleData);

    // Parse solution path (assuming it's a comma-separated string of move IDs)
    const solutionMoves: Move[] = []; // TODO: Fetch actual moves from Redis

    const reviewStatus = SolutionDetector.requiresModeratorReview(
      puzzle,
      solutionClaim as string,
      solutionMoves
    );

    res.json({
      status: 'success',
      data: {
        requiresReview: reviewStatus.required,
        reasons: reviewStatus.reasons,
        autoApprovalEligible: !reviewStatus.required,
      },
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to check review status',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      },
    });
  }
});

/**
 * GET /api/solution/:puzzleId/statistics
 * Gets completion statistics for a solved puzzle
 */
router.get<{ puzzleId: string }>('/:puzzleId/statistics', async (req, res): Promise<void> => {
  try {
    const { puzzleId } = req.params;

    // Get puzzle
    const puzzleData = await redis.get(`puzzle:${puzzleId}`);
    if (!puzzleData) {
      res.status(404).json({
        status: 'error',
        error: {
          code: 'PUZZLE_NOT_FOUND',
          message: 'Puzzle not found',
        },
      });
      return;
    }

    const puzzle = JSON.parse(puzzleData);
    puzzle.createdAt = new Date(puzzle.createdAt);
    if (puzzle.solvedAt) {
      puzzle.solvedAt = new Date(puzzle.solvedAt);
    }

    // Get puzzle state
    const { state } = await PuzzleStateManager.getPuzzleState(puzzleId, redis);
    if (!state) {
      res.status(404).json({
        status: 'error',
        error: {
          code: 'STATE_NOT_FOUND',
          message: 'Puzzle state not found',
        },
      });
      return;
    }

    // Get solution path from confirmation log if puzzle is solved
    let solutionPath: Move[] = [];
    if (puzzle.status === 'solved') {
      const confirmationData = await redis.get(`puzzle:${puzzleId}:solution_confirmation`);
      if (confirmationData) {
        const confirmation = JSON.parse(confirmationData);
        // TODO: Fetch actual moves from solution path IDs
        solutionPath = confirmation.solutionPath || [];
      }
    }

    // Calculate comprehensive statistics
    const report = StatisticsCalculator.generateCompletionReport(puzzle, state, solutionPath);

    res.json({
      status: 'success',
      data: {
        puzzleId,
        puzzleStatus: puzzle.status,
        report,
        generatedAt: new Date(),
      },
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Failed to generate statistics',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      },
    });
  }
});

export default router;
