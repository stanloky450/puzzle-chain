import { redis } from '@devvit/web/server';
import { redditService, VoteData } from './reddit-service-simple';
import { Move } from '../../shared/types/models';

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

    // Use simple key-value storage
    await redis.set(`${this.VOTE_CHECK_KEY}:${puzzleId}:${moveId}`, JSON.stringify(trackingData));
  }

  /**
   * Check all pending moves for a puzzle and update their vote status
   */
  async checkPendingMoves(puzzleId: string): Promise<Move[]> {
    // Simplified implementation - in practice you'd maintain an index
    const acceptedMoves: Move[] = [];
    console.log(`Checking pending moves for puzzle ${puzzleId}`);
    return acceptedMoves;
  }

  /**
   * Get vote ranking for all moves in a puzzle
   */
  async getMoveVoteRanking(
    puzzleId: string
  ): Promise<Array<{ moveId: string; votes: VoteData; isAccepted: boolean }>> {
    // Simplified implementation
    return [];
  }

  /**
   * Get all accepted moves for a puzzle
   */
  async getAcceptedMoves(puzzleId: string): Promise<string[]> {
    try {
      const acceptedMovesData = await redis.get(`${this.ACCEPTED_MOVES_KEY}:${puzzleId}`);
      return acceptedMovesData ? JSON.parse(acceptedMovesData) : [];
    } catch (error) {
      console.error('Error getting accepted moves:', error);
      return [];
    }
  }

  /**
   * Check if automatic acceptance should occur based on time window
   */
  async checkTimeBasedAcceptance(puzzleId: string): Promise<Move[]> {
    // Simplified implementation
    console.log(`Checking time-based acceptance for puzzle ${puzzleId}`);
    return [];
  }

  /**
   * Remove tracking for a puzzle (cleanup)
   */
  async cleanupPuzzleTracking(puzzleId: string): Promise<void> {
    await redis.del(`${this.ACCEPTED_MOVES_KEY}:${puzzleId}`);
  }
}

export const voteTracker = new VoteTracker();
