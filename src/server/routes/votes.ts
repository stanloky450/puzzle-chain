import express from 'express';
import { voteTracker } from '../services/vote-tracker-simple';
import { redditService } from '../services/reddit-service-simple';
import { StateManager } from '../core/state-manager';

const router = express.Router();

/**
 * GET /api/votes/:puzzleId/check
 * Check and update vote status for all pending moves in a puzzle
 */
router.get<{ puzzleId: string }>('/votes/:puzzleId/check', async (req, res) => {
  try {
    const { puzzleId } = req.params;

    // Check vote-based acceptance
    const voteAcceptedMoves = await voteTracker.checkPendingMoves(puzzleId);

    // Check time-based acceptance
    const timeAcceptedMoves = await voteTracker.checkTimeBasedAcceptance(puzzleId);

    const allAcceptedMoves = [...voteAcceptedMoves, ...timeAcceptedMoves];

    // Update puzzle state with newly accepted moves
    // Note: In a full implementation, you'd update the puzzle state here
    console.log(`Would update puzzle state with ${allAcceptedMoves.length} newly accepted moves`);

    res.json({
      status: 'success',
      newlyAccepted: allAcceptedMoves.length,
      moves: allAcceptedMoves,
    });
  } catch (error) {
    console.error('Error checking votes:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to check vote status',
    });
  }
});

/**
 * GET /api/votes/:puzzleId/ranking
 * Get vote-based ranking of all moves in a puzzle
 */
router.get<{ puzzleId: string }>('/votes/:puzzleId/ranking', async (req, res) => {
  try {
    const { puzzleId } = req.params;

    const ranking = await voteTracker.getMoveVoteRanking(puzzleId);

    res.json({
      status: 'success',
      ranking,
    });
  } catch (error) {
    console.error('Error getting vote ranking:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to get vote ranking',
    });
  }
});

/**
 * GET /api/votes/:puzzleId/accepted
 * Get all accepted moves for a puzzle
 */
router.get<{ puzzleId: string }>('/votes/:puzzleId/accepted', async (req, res) => {
  try {
    const { puzzleId } = req.params;

    const acceptedMoveIds = await voteTracker.getAcceptedMoves(puzzleId);

    res.json({
      status: 'success',
      acceptedMoves: acceptedMoveIds,
    });
  } catch (error) {
    console.error('Error getting accepted moves:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to get accepted moves',
    });
  }
});

/**
 * POST /api/votes/:puzzleId/track
 * Start tracking votes for a specific move
 */
router.post<{ puzzleId: string }>('/votes/:puzzleId/track', async (req, res) => {
  try {
    const { puzzleId } = req.params;
    const { moveId, commentId } = req.body;

    if (!moveId || !commentId) {
      return res.status(400).json({
        status: 'error',
        message: 'moveId and commentId are required',
      });
    }

    await voteTracker.trackMoveVotes(moveId, commentId, puzzleId);

    res.json({
      status: 'success',
      message: 'Vote tracking started',
    });
  } catch (error) {
    console.error('Error starting vote tracking:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to start vote tracking',
    });
  }
});

/**
 * GET /api/votes/comment/:commentId
 * Get current vote counts for a specific comment
 */
router.get<{ commentId: string }>('/votes/comment/:commentId', async (req, res) => {
  try {
    const { commentId } = req.params;

    const votes = await redditService.getCommentVotes(commentId);

    res.json({
      status: 'success',
      votes,
    });
  } catch (error) {
    console.error('Error getting comment votes:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to get comment votes',
    });
  }
});

export default router;
