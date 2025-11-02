import { reddit, context } from '@devvit/web/server';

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
      // Ensure commentId has the correct Reddit format
      const fullCommentId = commentId.startsWith('t1_')
        ? (commentId as `t1_${string}`)
        : (`t1_${commentId}` as const);
      const comment = await reddit.getCommentById(fullCommentId);

      return {
        upvotes: comment.score > 0 ? comment.score : 0, // Reddit API doesn't expose separate up/down votes
        downvotes: comment.score < 0 ? Math.abs(comment.score) : 0,
        score: comment.score || 0,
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
      // Ensure postId has the correct Reddit format
      const fullPostId = postId.startsWith('t3_')
        ? (postId as `t3_${string}`)
        : (`t3_${postId}` as const);
      const post = await reddit.getPostById(fullPostId);
      const comments = await post.comments.all();

      return comments.map((comment) => ({
        id: comment.id,
        body: comment.body || '',
        author: comment.authorId || 'unknown', // Use authorId instead of author.username
        created: new Date(comment.createdAt),
        parentId: comment.parentId || undefined,
        votes: {
          upvotes: comment.score > 0 ? comment.score : 0,
          downvotes: comment.score < 0 ? Math.abs(comment.score) : 0,
          score: comment.score || 0,
        },
      }));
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
  checkVoteThreshold(votes: VoteData, threshold: number): boolean {
    // Use simple score-based threshold
    return votes.score >= threshold;
  }

  /**
   * Get the current user context
   */
  getCurrentUser(): { userId?: string; username?: string } {
    return {
      userId: context.userId || undefined,
      username: undefined, // Username not directly available in context
    };
  }

  /**
   * Get post context information
   */
  getPostContext(): { postId?: string; subredditName?: string } {
    return {
      postId: context.postId || undefined,
      subredditName: context.subredditName || undefined,
    };
  }

  /**
   * Example of external API call from server
   * Note: External domains must be approved by Devvit team for production use
   */
  async makeExternalApiCall(url: string): Promise<any> {
    try {
      // This is how you make external API calls from the server
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': 'Devvit-App/1.0',
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`External API call failed for ${url}:`, error);
      throw error;
    }
  }

  /**
   * Example: Fetch data from a hypothetical puzzle API
   * This would need domain approval for production
   */
  async fetchPuzzleData(puzzleId: string): Promise<any> {
    // Example external API - would need to be approved
    const apiUrl = `https://api.example-puzzle-service.com/puzzles/${puzzleId}`;

    try {
      return await this.makeExternalApiCall(apiUrl);
    } catch (error) {
      console.error('Failed to fetch puzzle data:', error);
      // Return fallback data or throw error based on your needs
      return null;
    }
  }
}

export const redditService = new RedditService();
