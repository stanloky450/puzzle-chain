import express from 'express';
import { challengeResolver } from '../services/challenge-resolver-simple';
import { context } from '@devvit/web/server';

const router = express.Router();

/**
 * POST /api/challenges/:postId/detect
 * Detect challenges in Reddit comments for a post
 */
router.post<{ postId: string }>('/challenges/:postId/detect', async (req, res) => {
  try {
    const { postId } = req.params;

    const challenges = await challengeResolver.detectChallengesInComments(postId);

    res.json({
      status: 'success',
      data: {
        challengesFound: challenges.length,
        challenges,
      },
    });
  } catch (error) {
    console.error('Error detecting challenges:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to detect challenges',
    });
  }
});

/**
 * POST /api/challenges/create
 * Manually create a challenge
 */
router.post('/challenges/create', async (req, res) => {
  try {
    const { userId } = context;

    if (!userId) {
      return res.status(401).json({
        status: 'error',
        message: 'Authentication required',
      });
    }

    const { moveId, reason, contradiction, commentId } = req.body;

    if (!moveId || !reason || !contradiction) {
      return res.status(400).json({
        status: 'error',
        message: 'moveId, reason, and contradiction are required',
      });
    }

    const challenge = await challengeResolver.createChallenge(
      moveId,
      userId,
      reason,
      contradiction,
      commentId
    );

    res.status(201).json({
      status: 'success',
      data: challenge,
    });
  } catch (error) {
    console.error('Error creating challenge:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to create challenge',
    });
  }
});

/**
 * POST /api/challenges/:challengeId/vote
 * Submit a community vote on a challenge
 */
router.post<{ challengeId: string }>('/challenges/:challengeId/vote', async (req, res) => {
  try {
    const { userId } = context;
    const { challengeId } = req.params;
    const { vote } = req.body;

    if (!userId) {
      return res.status(401).json({
        status: 'error',
        message: 'Authentication required',
      });
    }

    if (!vote || !['uphold_challenge', 'dismiss_challenge'].includes(vote)) {
      return res.status(400).json({
        status: 'error',
        message: 'Vote must be either "uphold_challenge" or "dismiss_challenge"',
      });
    }

    await challengeResolver.submitChallengeVote(challengeId, userId, vote);

    // Get updated vote statistics
    const stats = await challengeResolver.getChallengeVoteStats(challengeId);

    res.json({
      status: 'success',
      data: {
        voteSubmitted: true,
        stats,
      },
    });
  } catch (error) {
    console.error('Error submitting challenge vote:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to submit vote',
    });
  }
});

/**
 * POST /api/challenges/:challengeId/resolve
 * Moderator resolution of a challenge
 */
router.post<{ challengeId: string }>('/challenges/:challengeId/resolve', async (req, res) => {
  try {
    const { userId } = context;
    const { challengeId } = req.params;
    const { decision, reasoning } = req.body;

    if (!userId) {
      return res.status(401).json({
        status: 'error',
        message: 'Authentication required',
      });
    }

    // In a real implementation, you'd check if user is a moderator
    // For now, we'll allow any authenticated user to resolve

    if (
      !decision ||
      !['challenge_upheld', 'challenge_dismissed', 'move_modified'].includes(decision)
    ) {
      return res.status(400).json({
        status: 'error',
        message: 'Decision must be "challenge_upheld", "challenge_dismissed", or "move_modified"',
      });
    }

    if (!reasoning) {
      return res.status(400).json({
        status: 'error',
        message: 'Reasoning is required for moderator resolution',
      });
    }

    await challengeResolver.resolveChallengeModerator(challengeId, userId, decision, reasoning);

    res.json({
      status: 'success',
      data: {
        resolved: true,
        decision,
        resolvedBy: userId,
      },
    });
  } catch (error) {
    console.error('Error resolving challenge:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to resolve challenge',
    });
  }
});

/**
 * GET /api/challenges/move/:moveId
 * Get all challenges for a specific move
 */
router.get<{ moveId: string }>('/challenges/move/:moveId', async (req, res) => {
  try {
    const { moveId } = req.params;

    const challenges = await challengeResolver.getMoveChallenges(moveId);

    res.json({
      status: 'success',
      data: challenges,
    });
  } catch (error) {
    console.error('Error getting move challenges:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to get challenges',
    });
  }
});

/**
 * GET /api/challenges/active
 * Get all active challenges in the system
 */
router.get('/challenges/active', async (req, res) => {
  try {
    const challenges = await challengeResolver.getActiveChallenges();

    res.json({
      status: 'success',
      data: challenges,
    });
  } catch (error) {
    console.error('Error getting active challenges:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to get active challenges',
    });
  }
});

/**
 * GET /api/challenges/:challengeId/stats
 * Get voting statistics for a challenge
 */
router.get<{ challengeId: string }>('/challenges/:challengeId/stats', async (req, res) => {
  try {
    const { challengeId } = req.params;

    const stats = await challengeResolver.getChallengeVoteStats(challengeId);

    res.json({
      status: 'success',
      data: stats,
    });
  } catch (error) {
    console.error('Error getting challenge stats:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to get challenge statistics',
    });
  }
});

export default router;
