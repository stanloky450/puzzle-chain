import { redis } from '@devvit/web/server';
import { commentParser } from './comment-parser';
import { redditService, CommentData } from './reddit-service';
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
  private readonly RESOLUTION_THRESHOLD = 5; // Votes needed for community resolution

  /**
   * Create a new challenge from a parsed comment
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

    // Save challenge
    await redis.hset(`${this.CHALLENGE_KEY}:${moveId}`, challenge.id, JSON.stringify(challenge));

    // Add to global challenges index
    await redis.sadd('all_challenges', challenge.id);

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

          // Find the move being challenged
          const targetMove = await this.findMoveByNumber(data.targetMoveNumber, postId);

          if (targetMove) {
            const challenge = await this.createChallenge(
              targetMove.id,
              data.author,
              data.reason,
              data.contradiction,
              comment.id
            );

            // Update with vote data
            challenge.votes = comment.votes;
            await this.updateChallenge(challenge);

            challenges.push(challenge);
          }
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
    await redis.hset(
      `${this.CHALLENGE_VOTES_KEY}:${challengeId}`,
      userId,
      JSON.stringify(voteRecord)
    );

    // Check if we have enough votes for resolution
    await this.checkCommunityResolution(challengeId);
  }

  /**
   * Check if a challenge has enough community votes for resolution
   */
  async checkCommunityResolution(challengeId: string): Promise<boolean> {
    const votes = await redis.hgetall(`${this.CHALLENGE_VOTES_KEY}:${challengeId}`);
    const voteRecords: ChallengeResolutionVote[] = Object.values(votes).map((v) => JSON.parse(v));

    if (voteRecords.length < this.RESOLUTION_THRESHOLD) {
      return false;
    }

    // Count votes
    const upholdVotes = voteRecords.filter((v) => v.vote === 'uphold_challenge').length;
    const dismissVotes = voteRecords.filter((v) => v.vote === 'dismiss_challenge').length;

    // Determine outcome (simple majority)
    const decision = upholdVotes > dismissVotes ? 'challenge_upheld' : 'challenge_dismissed';

    // Resolve the challenge
    await this.resolveChallengeByVote(challengeId, decision, voteRecords);

    return true;
  }

  /**
   * Resolve a challenge through community voting
   */
  async resolveChallengeByVote(
    challengeId: string,
    decision: 'challenge_upheld' | 'challenge_dismissed',
    votes: ChallengeResolutionVote[]
  ): Promise<void> {
    const challenge = await this.getChallenge(challengeId);
    if (!challenge) {
      throw new Error(`Challenge ${challengeId} not found`);
    }

    challenge.status = decision === 'challenge_upheld' ? 'resolved_valid' : 'resolved_invalid';
    challenge.resolution = {
      resolvedBy: 'community_vote',
      resolvedAt: new Date(),
      decision,
      reasoning: `Community vote: ${votes.filter((v) => v.vote === 'uphold_challenge').length} uphold, ${votes.filter((v) => v.vote === 'dismiss_challenge').length} dismiss`,
    };

    await this.updateChallenge(challenge);

    // If challenge is upheld, mark the move as rejected
    if (decision === 'challenge_upheld') {
      await this.rejectChallengedMove(challenge.moveId);
    }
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

    // Handle move status based on decision
    if (decision === 'challenge_upheld') {
      await this.rejectChallengedMove(challenge.moveId);
    } else if (decision === 'move_modified') {
      // In a full implementation, this would allow move modification
      console.log(`Move ${challenge.moveId} marked for modification`);
    }
  }

  /**
   * Get all challenges for a specific move
   */
  async getMoveChallenges(moveId: string): Promise<Challenge[]> {
    try {
      const challengeData = await redis.hgetall(`${this.CHALLENGE_KEY}:${moveId}`);
      return Object.values(challengeData).map((data) => {
        const challenge = JSON.parse(data);
        challenge.submittedAt = new Date(challenge.submittedAt);
        if (challenge.resolution?.resolvedAt) {
          challenge.resolution.resolvedAt = new Date(challenge.resolution.resolvedAt);
        }
        return challenge;
      });
    } catch (error) {
      console.error(`Error getting challenges for move ${moveId}:`, error);
      return [];
    }
  }

  /**
   * Get all active challenges in the system
   */
  async getActiveChallenges(): Promise<Challenge[]> {
    try {
      const challengeIds = await redis.smembers('all_challenges');
      const challenges: Challenge[] = [];

      for (const challengeId of challengeIds) {
        const challenge = await this.getChallenge(challengeId);
        if (challenge && ['submitted', 'under_review'].includes(challenge.status)) {
          challenges.push(challenge);
        }
      }

      return challenges.sort(
        (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()
      );
    } catch (error) {
      console.error('Error getting active challenges:', error);
      return [];
    }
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
    const votes = await redis.hgetall(`${this.CHALLENGE_VOTES_KEY}:${challengeId}`);
    const voteRecords: ChallengeResolutionVote[] = Object.values(votes).map((v) => JSON.parse(v));

    const upholdVotes = voteRecords.filter((v) => v.vote === 'uphold_challenge').length;
    const dismissVotes = voteRecords.filter((v) => v.vote === 'dismiss_challenge').length;

    return {
      totalVotes: voteRecords.length,
      upholdVotes,
      dismissVotes,
      needsMoreVotes: voteRecords.length < this.RESOLUTION_THRESHOLD,
    };
  }

  /**
   * Private helper methods
   */
  private async getChallenge(challengeId: string): Promise<Challenge | null> {
    try {
      // Find which move this challenge belongs to
      const allChallenges = await redis.smembers('all_challenges');

      for (const id of allChallenges) {
        if (id === challengeId) {
          // Search through all move challenge sets
          const keys = await redis.keys(`${this.CHALLENGE_KEY}:*`);

          for (const key of keys) {
            const challengeData = await redis.hget(key, challengeId);
            if (challengeData) {
              const challenge = JSON.parse(challengeData);
              challenge.submittedAt = new Date(challenge.submittedAt);
              if (challenge.resolution?.resolvedAt) {
                challenge.resolution.resolvedAt = new Date(challenge.resolution.resolvedAt);
              }
              return challenge;
            }
          }
        }
      }

      return null;
    } catch (error) {
      console.error(`Error getting challenge ${challengeId}:`, error);
      return null;
    }
  }

  private async updateChallenge(challenge: Challenge): Promise<void> {
    await redis.hset(
      `${this.CHALLENGE_KEY}:${challenge.moveId}`,
      challenge.id,
      JSON.stringify(challenge)
    );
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

  private async findMoveByNumber(moveNumber: number, postId: string): Promise<Move | null> {
    try {
      // In a real implementation, you'd have a better way to find moves by number
      // For now, we'll search through stored moves
      const keys = await redis.keys('move:*');

      for (const key of keys) {
        const moveData = await redis.get(key);
        if (moveData) {
          const move: Move = JSON.parse(moveData);
          if (move.moveNumber === moveNumber) {
            return move;
          }
        }
      }

      return null;
    } catch (error) {
      console.error(`Error finding move ${moveNumber}:`, error);
      return null;
    }
  }

  private generateChallengeId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `challenge_${timestamp}_${random}`;
  }
}

export const challengeResolver = new ChallengeResolver();
