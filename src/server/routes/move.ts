/**
 * Move operation API endpoints
 * Handles move submission, validation, challenges, and retrieval
 */

import express from 'express';
import { redis, context } from '@devvit/web/server';
import { MoveValidator } from '../core/move-validator.js';
import { PuzzleStateManager } from '../core/puzzle-state-manager.js';
import { voteTracker } from '../services/vote-tracker-simple.js';
import {
  SubmitMoveRequest,
  SubmitMoveResponse,
  ValidateMoveResponse,
  ChallengeMoveRequest,
  ChallengeMoveResponse,
  GetMovesResponse,
} from '../../shared/types/api.js';
import { Puzzle, Move } from '../../shared/types/models.js';

const router = express.Router();

/**
 * POST /api/move/submit
 * Submits a new move for validation and potential acceptance
 */
router.post<{}, SubmitMoveResponse, SubmitMoveRequest>(
  '/submit',
  async (req, res): Promise<void> => {
    try {
      const { userId } = context;

      if (!userId) {
        res.status(401).json({
          status: 'error',
          error: {
            code: 'UNAUTHORIZED',
            message: 'User authentication required',
          },
        });
        return;
      }

      // Validate request body
      if (
        !req.body ||
        !req.body.puzzleId ||
        !req.body.claim ||
        !req.body.reason ||
        !req.body.respondsTo
      ) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'INVALID_REQUEST',
            message: 'Request must include puzzleId, claim, reason, and respondsTo fields',
          },
        });
        return;
      }

      const { puzzleId, claim, reason, respondsTo, branchId } = req.body;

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

      // Check if puzzle is active
      if (puzzle.status !== 'active') {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'PUZZLE_INACTIVE',
            message: 'Cannot submit moves to inactive puzzle',
          },
        });
        return;
      }

      // Get puzzle state
      const { state, validation: stateValidation } = await PuzzleStateManager.getPuzzleState(
        puzzleId,
        redis
      );

      if (!state) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'STATE_NOT_FOUND',
            message: 'Puzzle state not found',
            details: { error: stateValidation.message },
          },
        });
        return;
      }

      // Determine next move number
      const allMoves = [...state.acceptedMoves];
      for (const branch of state.branches) {
        allMoves.push(...branch.moves);
      }
      const nextMoveNumber = Math.max(0, ...allMoves.map((m) => m.moveNumber)) + 1;

      // Create move object
      const move: Move = {
        id: generateMoveId(),
        puzzleId,
        moveNumber: nextMoveNumber,
        claim: claim.trim(),
        reason: reason.trim(),
        respondsTo: respondsTo.trim(),
        author: userId,
        submittedAt: new Date(),
        status: 'pending',
        votes: {
          upvotes: 0,
          downvotes: 0,
        },
        ...(branchId && { branchId }),
      };

      // Construct move text for validation
      const moveText = `Move ${move.moveNumber} — ${move.claim} — Reason: ${move.reason} — Responds to: ${move.respondsTo}`;

      // Validate move
      const moveValidation = MoveValidator.validateMove(moveText, puzzle, state);

      if (!moveValidation.isValid) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'VALIDATION_FAILED',
            message: 'Move validation failed',
            details: {
              formatErrors: moveValidation.formatErrors,
              logicErrors: moveValidation.logicErrors,
              contradictions: moveValidation.contradictions,
            },
          },
        });
        return;
      }

      // Save move to pending moves
      const moveKey = `move:${move.id}`;
      await redis.set(moveKey, JSON.stringify(move));

      // Add move to puzzle state (as pending)
      const { validation: addMoveValidation } = await PuzzleStateManager.addPendingMove(
        puzzleId,
        move,
        redis
      );

      if (!addMoveValidation.isValid) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'STATE_UPDATE_FAILED',
            message: 'Failed to add move to puzzle state',
            details: { error: addMoveValidation.message },
          },
        });
        return;
      }

      // Start vote tracking for this move
      // Note: In a real implementation, the commentId would come from Reddit comment creation
      // For now, we'll use a placeholder that would be replaced with actual Reddit integration
      const commentId = `comment_${move.id}`;
      try {
        await voteTracker.trackMoveVotes(move.id, commentId, puzzleId);
      } catch (voteError) {
        console.warn('Failed to start vote tracking:', voteError);
        // Don't fail the move submission if vote tracking fails
      }

      res.status(201).json({
        status: 'success',
        data: move,
      });
    } catch (error) {
      console.error('Error submitting move:', error);
      res.status(500).json({
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to submit move',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      });
    }
  }
);

/**
 * GET /api/move/:id/validate
 * Validates a move without submitting it
 */
router.get<{ id: string }, ValidateMoveResponse>(
  '/:id/validate',
  async (req, res): Promise<void> => {
    try {
      const moveId = req.params.id;

      if (!moveId) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'MISSING_MOVE_ID',
            message: 'Move ID is required',
          },
        });
        return;
      }

      // Retrieve move
      const moveKey = `move:${moveId}`;
      const moveData = await redis.get(moveKey);

      if (!moveData) {
        res.status(404).json({
          status: 'error',
          error: {
            code: 'MOVE_NOT_FOUND',
            message: `Move with ID ${moveId} not found`,
          },
        });
        return;
      }

      let move: Move;
      try {
        move = JSON.parse(moveData);
        move.submittedAt = new Date(move.submittedAt);
      } catch (parseError) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'DATA_CORRUPTION',
            message: 'Move data is corrupted',
          },
        });
        return;
      }

      // Retrieve puzzle
      const puzzleKey = `puzzle:${move.puzzleId}`;
      const puzzleData = await redis.get(puzzleKey);

      if (!puzzleData) {
        res.status(404).json({
          status: 'error',
          error: {
            code: 'PUZZLE_NOT_FOUND',
            message: 'Associated puzzle not found',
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

      // Get puzzle state
      const { state, validation: stateValidation } = await PuzzleStateManager.getPuzzleState(
        move.puzzleId,
        redis
      );

      if (!state) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'STATE_NOT_FOUND',
            message: 'Puzzle state not found',
            details: { error: stateValidation.message },
          },
        });
        return;
      }

      // Construct move text for validation
      const moveText = `Move ${move.moveNumber} — ${move.claim} — Reason: ${move.reason} — Responds to: ${move.respondsTo}`;

      // Validate move
      const moveValidation = MoveValidator.validateMove(moveText, puzzle, state);

      res.json({
        status: 'success',
        data: {
          isValid: moveValidation.isValid,
          errors: [...moveValidation.formatErrors, ...moveValidation.logicErrors],
          warnings: moveValidation.warnings,
        },
      });
    } catch (error) {
      console.error('Error validating move:', error);
      res.status(500).json({
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to validate move',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      });
    }
  }
);

/**
 * POST /api/move/:id/challenge
 * Challenges an existing move with contradiction evidence
 */
router.post<{ id: string }, ChallengeMoveResponse, ChallengeMoveRequest>(
  '/:id/challenge',
  async (req, res): Promise<void> => {
    try {
      const { userId } = context;
      const moveId = req.params.id;

      if (!userId) {
        res.status(401).json({
          status: 'error',
          error: {
            code: 'UNAUTHORIZED',
            message: 'User authentication required',
          },
        });
        return;
      }

      if (!moveId) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'MISSING_MOVE_ID',
            message: 'Move ID is required',
          },
        });
        return;
      }

      if (!req.body || !req.body.reason || !req.body.contradiction) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'INVALID_REQUEST',
            message: 'Request must include reason and contradiction fields',
          },
        });
        return;
      }

      // Retrieve move
      const moveKey = `move:${moveId}`;
      const moveData = await redis.get(moveKey);

      if (!moveData) {
        res.status(404).json({
          status: 'error',
          error: {
            code: 'MOVE_NOT_FOUND',
            message: `Move with ID ${moveId} not found`,
          },
        });
        return;
      }

      let move: Move;
      try {
        move = JSON.parse(moveData);
        move.submittedAt = new Date(move.submittedAt);
      } catch (parseError) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'DATA_CORRUPTION',
            message: 'Move data is corrupted',
          },
        });
        return;
      }

      // Check if move can be challenged
      if (move.status === 'rejected') {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'MOVE_ALREADY_REJECTED',
            message: 'Cannot challenge already rejected move',
          },
        });
        return;
      }

      if (move.author === userId) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'CANNOT_CHALLENGE_OWN_MOVE',
            message: 'Cannot challenge your own move',
          },
        });
        return;
      }

      // Create challenge record
      const challengeId = generateChallengeId();
      const challenge = {
        id: challengeId,
        moveId,
        challengerId: userId,
        reason: req.body.reason.trim(),
        contradiction: req.body.contradiction.trim(),
        submittedAt: new Date(),
        status: 'submitted',
      };

      // Save challenge
      const challengeKey = `challenge:${challengeId}`;
      await redis.set(challengeKey, JSON.stringify(challenge));

      // Update move status to challenged
      const challengedMove: Move = {
        ...move,
        status: 'challenged',
      };

      await redis.set(moveKey, JSON.stringify(challengedMove));

      // Add challenge reference to move challenges list
      const challengesKey = `move_challenges:${moveId}`;
      const existingChallenges = await redis.get(challengesKey);
      const challenges = existingChallenges ? JSON.parse(existingChallenges) : [];
      challenges.push(challengeId);
      await redis.set(challengesKey, JSON.stringify(challenges));

      res.status(201).json({
        status: 'success',
        data: {
          challengeId,
          status: 'submitted',
        },
      });
    } catch (error) {
      console.error('Error challenging move:', error);
      res.status(500).json({
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to challenge move',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      });
    }
  }
);

/**
 * GET /api/moves/:puzzleId
 * Retrieves all moves for a puzzle
 */
router.get<{ puzzleId: string }, GetMovesResponse>(
  '/:puzzleId',
  async (req, res): Promise<void> => {
    try {
      const puzzleId = req.params.puzzleId;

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

      // Verify puzzle exists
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

      // Get puzzle state which contains all moves
      const { state, validation: stateValidation } = await PuzzleStateManager.getPuzzleState(
        puzzleId,
        redis
      );

      if (!state) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'STATE_NOT_FOUND',
            message: 'Puzzle state not found',
            details: { error: stateValidation.message },
          },
        });
        return;
      }

      // Collect all moves from accepted moves and branches
      const allMoves: Move[] = [...state.acceptedMoves];

      for (const branch of state.branches) {
        allMoves.push(...branch.moves);
      }

      // Sort moves by submission time
      allMoves.sort(
        (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()
      );

      res.json({
        status: 'success',
        data: allMoves,
      });
    } catch (error) {
      console.error('Error retrieving moves:', error);
      res.status(500).json({
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to retrieve moves',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      });
    }
  }
);

/**
 * Generates a unique move ID
 */
function generateMoveId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `move_${timestamp}_${random}`;
}

/**
 * Generates a unique challenge ID
 */
function generateChallengeId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `challenge_${timestamp}_${random}`;
}

export default router;
