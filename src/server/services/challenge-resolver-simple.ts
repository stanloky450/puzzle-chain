import { redis } from '@devvit/web/server';
import { commentParser } from './comment-parser';
import { redditService } from './reddit-service-simple';
import { Move } from '../../shared/types/models';

export interface Challenge {
  id: string;
  moveId: string;
  challengerId: string;
  reason: string;
  contradiction: string;
  submittedAt: Date;
  status: 'submitted' | 'under_review' | 'resolved_valid' | 'resolved_invalid' | 'dismissed';
  commentId?: string;
  votes?: {
    upvotes: number;
    downvotes: number;
    score: number;
  };
  resolution?: {
    resolvedBy: string;
    resolvedAt: Date;
    decision: 'challenge_upheld' | 'challenge_dismissed' | 'move_modified';
    reasoning: string;
  };
}

export interface ChallengeResolutionVote {
  challengeId: string;
  userId: string;
  vote: 'uphold_challenge' | 'dismiss_challenge';
  submittedAt: Date;
}

export class ChallengeResolver {
  private readonly CHALLENGE_KEY = 'challenges';
  private readonly CHALLENGE_VOTES_KEY = 'challenge_votes';
  private readonly RESOLUTION_THRESHOLD = 5;

  /**
   * Create a new challenge
   */
  async createChallenge(
    moveId: string,
    challengerId: string,
    reason: string,
    contradiction: string,
    commentId?: string
  ): Promise<Challenge> {
    const challenge: Challenge = {
      id: this.generateChallengeId(),
      moveId,
      challengerId,
      reason: reason.trim(),
      contradiction: contradiction.trim(),
      submittedAt: new Date(),
      status: 'submitted',
      commentId,
    };

    // Save challenge using simple key-value storage
    await redis.set(`${this.CHALLENGE_KEY}:${challenge.id}`, JSON.stringify(challenge));

    return challenge;
  }

  /**
   * Parse Reddit comments to detect challenges
   */
  async detectChallengesInComments(postId: string): Promise<Challenge[]> {
    try {
      const comments = await redditService.getPostComments(postId);
      const challenges: Challenge[] = [];

      for (const comment of comments) {
        const challengeResult = commentParser.parseChallenge(comment);

        if (challengeResult.isChallenge && challengeResult.challengeData) {
          const data = challengeResult.challengeData;

          const challenge = await this.createChallenge(
            `move_${data.targetMoveNumber}`, // Simplified move ID
            data.author,
            data.reason,
            data.contradiction,
            comment.id
          );

          challenge.votes = comment.votes;
          await this.updateChallenge(challenge);

          challenges.push(challenge);
        }
      }

      return challenges;
    } catch (error) {
      console.error('Error detecting challenges in comments:', error);
      return [];
    }
  }

  /**
   * Submit a community vote on a challenge
   */
  async submitChallengeVote(
    challengeId: string,
    userId: string,
    vote: 'uphold_challenge' | 'dismiss_challenge'
  ): Promise<void> {
    const voteRecord: ChallengeResolutionVote = {
      challengeId,
      userId,
      vote,
      submittedAt: new Date(),
    };

    // Store the vote
    await redis.set(
      `${this.CHALLENGE_VOTES_KEY}:${challengeId}:${userId}`,
      JSON.stringify(voteRecord)
    );
  }

  /**
   * Moderator resolution of a challenge
   */
  async resolveChallengeModerator(
    challengeId: string,
    moderatorId: string,
    decision: 'challenge_upheld' | 'challenge_dismissed' | 'move_modified',
    reasoning: string
  ): Promise<void> {
    const challenge = await this.getChallenge(challengeId);
    if (!challenge) {
      throw new Error(`Challenge ${challengeId} not found`);
    }

    challenge.status =
      decision === 'challenge_upheld'
        ? 'resolved_valid'
        : decision === 'challenge_dismissed'
          ? 'resolved_invalid'
          : 'resolved_valid';

    challenge.resolution = {
      resolvedBy: moderatorId,
      resolvedAt: new Date(),
      decision,
      reasoning: reasoning.trim(),
    };

    await this.updateChallenge(challenge);

    if (decision === 'challenge_upheld') {
      await this.rejectChallengedMove(challenge.moveId);
    }
  }

  /**
   * Get all challenges for a specific move
   */
  async getMoveChallenges(moveId: string): Promise<Challenge[]> {
    // Simplified implementation - in practice you'd maintain an index
    console.log(`Getting challenges for move ${moveId}`);
    return [];
  }

  /**
   * Get all active challenges in the system
   */
  async getActiveChallenges(): Promise<Challenge[]> {
    // Simplified implementation - in practice you'd maintain an index
    return [];
  }

  /**
   * Get challenge voting statistics
   */
  async getChallengeVoteStats(challengeId: string): Promise<{
    totalVotes: number;
    upholdVotes: number;
    dismissVotes: number;
    needsMoreVotes: boolean;
  }> {
    // Simplified implementation
    return {
      totalVotes: 0,
      upholdVotes: 0,
      dismissVotes: 0,
      needsMoreVotes: true,
    };
  }

  /**
   * Private helper methods
   */
  private async getChallenge(challengeId: string): Promise<Challenge | null> {
    try {
      const challengeData = await redis.get(`${this.CHALLENGE_KEY}:${challengeId}`);
      if (challengeData) {
        const challenge = JSON.parse(challengeData);
        challenge.submittedAt = new Date(challenge.submittedAt);
        if (challenge.resolution?.resolvedAt) {
          challenge.resolution.resolvedAt = new Date(challenge.resolution.resolvedAt);
        }
        return challenge;
      }
      return null;
    } catch (error) {
      console.error(`Error getting challenge ${challengeId}:`, error);
      return null;
    }
  }

  private async updateChallenge(challenge: Challenge): Promise<void> {
    await redis.set(`${this.CHALLENGE_KEY}:${challenge.id}`, JSON.stringify(challenge));
  }

  private async rejectChallengedMove(moveId: string): Promise<void> {
    try {
      const moveData = await redis.get(`move:${moveId}`);
      if (moveData) {
        const move: Move = JSON.parse(moveData);
        move.status = 'rejected';
        await redis.set(`move:${moveId}`, JSON.stringify(move));
      }
    } catch (error) {
      console.error(`Error rejecting move ${moveId}:`, error);
    }
  }

  private generateChallengeId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `challenge_${timestamp}_${random}`;
  }
}

export const challengeResolver = new ChallengeResolver();
