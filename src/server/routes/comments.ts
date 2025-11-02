import express from 'express';
import { commentParser } from '../services/comment-parser';
import { redditService } from '../services/reddit-service-simple';
import { voteTracker } from '../services/vote-tracker-simple';
// Removed unused import

const router = express.Router();

/**
 * POST /api/comments/:postId/parse
 * Parse all comments from a Reddit post to extract moves
 */
router.post<{ postId: string }>('/comments/:postId/parse', async (req, res) => {
  try {
    const { postId } = req.params;
    const { puzzleId } = req.body;

    if (!puzzleId) {
      return res.status(400).json({
        status: 'error',
        message: 'puzzleId is required',
      });
    }

    // Parse all comments from the post
    const parseResults = await commentParser.parsePostComments(postId);

    // Filter to valid moves only
    const validMoves = commentParser.filterMoveComments(parseResults);

    // Process valid moves
    const processedMoves = [];
    for (const result of validMoves) {
      if (result.parsedMove && result.originalComment) {
        // Create move object
        const move = commentParser.createMoveFromParsedData(
          result.parsedMove,
          result.originalComment,
          puzzleId
        );

        // Start vote tracking
        await voteTracker.trackMoveVotes(move.id, result.originalComment.id, puzzleId);

        processedMoves.push(move);
      }
    }

    // Get statistics
    const stats = commentParser.getMoveStatistics(parseResults);

    res.json({
      status: 'success',
      data: {
        processedMoves,
        statistics: stats,
        parseResults: parseResults.map((r) => ({
          isMove: r.isMove,
          isValid: r.parsedMove?.isValid || false,
          errors: r.errors,
          commentId: r.originalComment.id,
          author: r.originalComment.author,
        })),
      },
    });
  } catch (error) {
    console.error('Error parsing comments:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to parse comments',
    });
  }
});

/**
 * GET /api/comments/:commentId/parse
 * Parse a single comment to check if it's a valid move
 */
router.get<{ commentId: string }>('/comments/:commentId/parse', async (req, res) => {
  try {
    const { commentId } = req.params;

    // Get comment data from Reddit
    const votes = await redditService.getCommentVotes(commentId);

    // For this example, we'll need the comment body
    // In a real implementation, you'd fetch the full comment
    const mockComment = {
      id: commentId,
      body: (req.query.body as string) || '',
      author: 'unknown',
      created: new Date(),
      votes,
    };

    if (!mockComment.body) {
      return res.status(400).json({
        status: 'error',
        message: 'Comment body is required for parsing',
      });
    }

    const parseResult = commentParser.parseComment(mockComment);

    res.json({
      status: 'success',
      data: parseResult,
    });
  } catch (error) {
    console.error('Error parsing comment:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to parse comment',
    });
  }
});

/**
 * POST /api/comments/monitor
 * Monitor specific comments for updates and edits
 */
router.post('/comments/monitor', async (req, res) => {
  try {
    const { commentIds } = req.body;

    if (!Array.isArray(commentIds)) {
      return res.status(400).json({
        status: 'error',
        message: 'commentIds must be an array',
      });
    }

    const updates = await commentParser.monitorCommentUpdates(commentIds);

    res.json({
      status: 'success',
      data: {
        monitoredComments: commentIds.length,
        updates: Object.fromEntries(updates),
      },
    });
  } catch (error) {
    console.error('Error monitoring comments:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to monitor comments',
    });
  }
});

/**
 * POST /api/comments/:commentId/validate-format
 * Validate if a comment matches the expected move format
 */
router.post<{ commentId: string }>('/comments/:commentId/validate-format', async (req, res) => {
  try {
    const { commentId } = req.params;
    const { body } = req.body;

    if (!body) {
      return res.status(400).json({
        status: 'error',
        message: 'Comment body is required',
      });
    }

    const mockComment = {
      id: commentId,
      body,
      author: 'unknown',
      created: new Date(),
      votes: { upvotes: 0, downvotes: 0, score: 0 },
    };

    const parseResult = commentParser.parseComment(mockComment);

    res.json({
      status: 'success',
      data: {
        isValidMove: parseResult.isMove && parseResult.parsedMove?.isValid,
        formatErrors: parseResult.errors,
        parsedData: parseResult.parsedMove,
      },
    });
  } catch (error) {
    console.error('Error validating comment format:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to validate comment format',
    });
  }
});

/**
 * GET /api/comments/:postId/statistics
 * Get parsing statistics for all comments in a post
 */
router.get<{ postId: string }>('/comments/:postId/statistics', async (req, res) => {
  try {
    const { postId } = req.params;

    const parseResults = await commentParser.parsePostComments(postId);
    const stats = commentParser.getMoveStatistics(parseResults);

    res.json({
      status: 'success',
      data: stats,
    });
  } catch (error) {
    console.error('Error getting comment statistics:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to get comment statistics',
    });
  }
});

export default router;
