import { redis } from '@devvit/web/server';
import { redditService, VoteData } from './reddit-service';
import { Move } from '../../shared/types/models';
import { StateManager } from '../core/state-manager';
import { StateManager } from '../core/state-manager';

export interface VoteTrackingData {
  commentId: string;
  moveId: string;
  puzzleId: string;
  lastVoteCount: VoteData;
  lastChecked: Date;
  isAccepted: boolean;
}

export class VoteTracker {
  private readonly VOTE_CHECK_KEY = 'vote_tracking';
  private readonly ACCEPTED_MOVES_KEY = 'accepted_moves';

  /**
   * Start tracking votes for a submitted move
   */
  async trackMoveVotes(moveId: string, commentId: string, puzzleId: string): Promise<void> {
    const votes = await redditService.getCommentVotes(commentId);

    const trackingData: VoteTrackingData = {
      commentId,
      moveId,
      puzzleId,
      lastVoteCount: votes,
      lastChecked: new Date(),
      isAccepted: false,
    };

    await redis.hset(`${this.VOTE_CHECK_KEY}:${puzzleId}`, moveId, JSON.stringify(trackingData));
  }

  /**
   * Check all pending moves for a puzzle and update their vote status
   */
  async checkPendingMoves(puzzleId: string): Promise<Move[]> {
    const trackingData = await redis.hGetAll(`${this.VOTE_CHECK_KEY}:${puzzleId}`);
    const { state: puzzle } = await StateManager.getPuzzleState(puzzleId, redis);

    if (!puzzle) {
      throw new Error(`Puzzle ${puzzleId} not found`);
    }

    const acceptedMoves: Move[] = [];

    for (const [moveId, dataStr] of Object.entries(trackingData)) {
      const data: VoteTrackingData = JSON.parse(dataStr);

      if (data.isAccepted) {
        continue; // Already processed
      }

      // Get current vote counts
      const currentVotes = await redditService.getCommentVotes(data.commentId);

      // Check if move meets acceptance threshold
      const meetsThreshold = redditService.checkVoteThreshold(
        currentVotes,
        puzzle.config.upvoteThreshold
      );

      if (meetsThreshold) {
        // Mark as accepted
        data.isAccepted = true;
        data.lastVoteCount = currentVotes;
        data.lastChecked = new Date();

        await redis.hset(`${this.VOTE_CHECK_KEY}:${puzzleId}`, moveId, JSON.stringify(data));

        // Get the move and mark it as accepted
        const move = await this.getMoveById(moveId);
        if (move) {
          move.status = 'accepted';
          move.votes = {
            upvotes: currentVotes.upvotes,
            downvotes: currentVotes.downvotes,
          };

          acceptedMoves.push(move);

          // Add to accepted moves list
          await redis.sadd(`${this.ACCEPTED_MOVES_KEY}:${puzzleId}`, moveId);
        }
      } else {
        // Update vote counts
        data.lastVoteCount = currentVotes;
        data.lastChecked = new Date();

        await redis.hset(`${this.VOTE_CHECK_KEY}:${puzzleId}`, moveId, JSON.stringify(data));
      }
    }

    return acceptedMoves;
  }

  /**
   * Get vote ranking for all moves in a puzzle
   */
  async getMoveVoteRanking(
    puzzleId: string
  ): Promise<Array<{ moveId: string; votes: VoteData; isAccepted: boolean }>> {
    const trackingData = await redis.hgetall(`${this.VOTE_CHECK_KEY}:${puzzleId}`);
    const ranking: Array<{ moveId: string; votes: VoteData; isAccepted: boolean }> = [];

    for (const [moveId, dataStr] of Object.entries(trackingData)) {
      const data: VoteTrackingData = JSON.parse(dataStr);

      // Get fresh vote counts
      const currentVotes = await redditService.getCommentVotes(data.commentId);

      ranking.push({
        moveId,
        votes: currentVotes,
        isAccepted: data.isAccepted,
      });
    }

    // Sort by score (highest first)
    return ranking.sort((a, b) => b.votes.score - a.votes.score);
  }

  /**
   * Get all accepted moves for a puzzle
   */
  async getAcceptedMoves(puzzleId: string): Promise<string[]> {
    return await redis.smembers(`${this.ACCEPTED_MOVES_KEY}:${puzzleId}`);
  }

  /**
   * Check if automatic acceptance should occur based on time window
   */
  async checkTimeBasedAcceptance(puzzleId: string): Promise<Move[]> {
    const { state: puzzle } = await StateManager.getPuzzleState(puzzleId, redis);
    if (!puzzle || !puzzle.config.timeWindow) {
      return [];
    }

    const trackingData = await redis.hgetall(`${this.VOTE_CHECK_KEY}:${puzzleId}`);
    const timeWindowMs = puzzle.config.timeWindow * 60 * 60 * 1000; // Convert hours to ms
    const now = new Date();
    const acceptedMoves: Move[] = [];

    for (const [moveId, dataStr] of Object.entries(trackingData)) {
      const data: VoteTrackingData = JSON.parse(dataStr);

      if (data.isAccepted) {
        continue;
      }

      const move = await this.getMoveById(moveId);
      if (!move) {
        continue;
      }

      const moveAge = now.getTime() - move.submittedAt.getTime();

      if (moveAge >= timeWindowMs) {
        const currentVotes = await redditService.getCommentVotes(data.commentId);

        // Check if it has positive score after time window
        if (currentVotes.score > 0) {
          data.isAccepted = true;
          data.lastVoteCount = currentVotes;
          data.lastChecked = new Date();

          await redis.hset(`${this.VOTE_CHECK_KEY}:${puzzleId}`, moveId, JSON.stringify(data));

          move.status = 'accepted';
          move.votes = {
            upvotes: currentVotes.upvotes,
            downvotes: currentVotes.downvotes,
          };

          acceptedMoves.push(move);
          await redis.sadd(`${this.ACCEPTED_MOVES_KEY}:${puzzleId}`, moveId);
        }
      }
    }

    return acceptedMoves;
  }

  /**
   * Helper method to get move by ID
   */
  private async getMoveById(moveId: string): Promise<Move | null> {
    try {
      const moveData = await redis.get(`move:${moveId}`);
      return moveData ? JSON.parse(moveData) : null;
    } catch (error) {
      console.error(`Error fetching move ${moveId}:`, error);
      return null;
    }
  }

  /**
   * Remove tracking for a puzzle (cleanup)
   */
  async cleanupPuzzleTracking(puzzleId: string): Promise<void> {
    await redis.del(`${this.VOTE_CHECK_KEY}:${puzzleId}`);
    await redis.del(`${this.ACCEPTED_MOVES_KEY}:${puzzleId}`);
  }
}

export const voteTracker = new VoteTracker();
