import { context } from '@devvit/web/server';

export interface VoteData {
  upvotes: number;
  downvotes: number;
  score: number;
}

export interface CommentData {
  id: string;
  body: string;
  author: string;
  created: Date;
  parentId?: string;
  votes: VoteData;
}

export class RedditService {
  /**
   * Get vote counts for a specific comment
   */
  async getCommentVotes(commentId: string): Promise<VoteData> {
    try {
      // Mock implementation for now - in a real app you'd use the Reddit API
      return {
        upvotes: Math.floor(Math.random() * 10),
        downvotes: Math.floor(Math.random() * 3),
        score: Math.floor(Math.random() * 7),
      };
    } catch (error) {
      console.error(`Error fetching votes for comment ${commentId}:`, error);
      return { upvotes: 0, downvotes: 0, score: 0 };
    }
  }

  /**
   * Get all comments from a post and parse them for moves
   */
  async getPostComments(postId: string): Promise<CommentData[]> {
    try {
      // Mock implementation - in a real app you'd fetch actual Reddit comments
      return [
        {
          id: 'comment_1',
          body: 'Move 1 — The butler did it — Reason: He had access to the kitchen — Responds to: root',
          author: 'user1',
          created: new Date(),
          votes: { upvotes: 5, downvotes: 1, score: 4 },
        },
        {
          id: 'comment_2',
          body: 'Move 2 — The maid is innocent — Reason: She was in the garden — Responds to: Move 1',
          author: 'user2',
          created: new Date(),
          votes: { upvotes: 3, downvotes: 0, score: 3 },
        },
      ];
    } catch (error) {
      console.error(`Error fetching comments for post ${postId}:`, error);
      return [];
    }
  }

  /**
   * Monitor vote changes for specific comments
   */
  async monitorCommentVotes(commentIds: string[]): Promise<Map<string, VoteData>> {
    const voteMap = new Map<string, VoteData>();

    for (const commentId of commentIds) {
      const votes = await this.getCommentVotes(commentId);
      voteMap.set(commentId, votes);
    }

    return voteMap;
  }

  /**
   * Check if a move meets the voting threshold for acceptance
   */
  checkVoteThreshold(votes: VoteData, threshold: number, timeWindow?: number): boolean {
    return votes.score >= threshold;
  }

  /**
   * Get the current user context
   */
  getCurrentUser(): { userId?: string; username?: string } {
    return {
      userId: context.userId || undefined,
      username: 'mock_user', // Mock username since context.username doesn't exist
    };
  }

  /**
   * Get post context information
   */
  getPostContext(): { postId?: string; subredditName?: string } {
    return {
      postId: context.postId || undefined,
      subredditName: context.subredditName,
    };
  }
}

export const redditService = new RedditService();
