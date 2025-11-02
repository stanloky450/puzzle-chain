import { Move } from '../../shared/types/models';
import { redditService, CommentData } from './reddit-service-simple';

export interface ParsedMove {
  moveNumber: number;
  claim: string;
  reason: string;
  respondsTo: string;
  isValid: boolean;
  errors: string[];
}

export interface CommentParseResult {
  isMove: boolean;
  parsedMove?: ParsedMove;
  originalComment: CommentData;
  errors: string[];
}

export class CommentParser {
  private readonly MOVE_PATTERN =
    /^Move\s+(\d+)\s*—\s*(.+?)\s*—\s*Reason:\s*(.+?)\s*—\s*Responds\s+to:\s*(.+?)$/i;
  private readonly CHALLENGE_PATTERN =
    /^Challenge\s+Move\s+(\d+)\s*—\s*(.+?)\s*—\s*Contradiction:\s*(.+?)$/i;

  /**
   * Parse a single comment to extract move data
   */
  parseComment(comment: CommentData): CommentParseResult {
    const result: CommentParseResult = {
      isMove: false,
      originalComment: comment,
      errors: [],
    };

    // Clean up comment body
    const cleanBody = this.cleanCommentBody(comment.body);

    // Try to parse as a move
    const moveMatch = cleanBody.match(this.MOVE_PATTERN);

    if (moveMatch) {
      result.isMove = true;
      result.parsedMove = this.extractMoveData(moveMatch, comment);

      // Validate the parsed move
      const validation = this.validateParsedMove(result.parsedMove);
      result.parsedMove.isValid = validation.isValid;
      result.parsedMove.errors = validation.errors;
      result.errors = validation.errors;
    } else {
      // Check if it looks like an attempted move format
      if (this.looksLikeMove(cleanBody)) {
        result.errors.push('Comment appears to be a move but does not match required format');
        result.errors.push(
          'Expected format: Move # — [Claim] — Reason: [justification] — Responds to: [prior move]'
        );
      }
    }

    return result;
  }

  /**
   * Parse all comments from a post to find moves
   */
  async parsePostComments(postId: string): Promise<CommentParseResult[]> {
    try {
      const comments = await redditService.getPostComments(postId);
      return comments.map((comment) => this.parseComment(comment));
    } catch (error) {
      console.error('Error parsing post comments:', error);
      return [];
    }
  }

  /**
   * Extract move data from regex match
   */
  private extractMoveData(match: RegExpMatchArray, comment: CommentData): ParsedMove {
    return {
      moveNumber: parseInt(match[1], 10),
      claim: match[2].trim(),
      reason: match[3].trim(),
      respondsTo: match[4].trim(),
      isValid: false, // Will be set by validation
      errors: [],
    };
  }

  /**
   * Clean comment body for parsing
   */
  private cleanCommentBody(body: string): string {
    return body
      .replace(/\n/g, ' ') // Replace newlines with spaces
      .replace(/\s+/g, ' ') // Collapse multiple spaces
      .trim();
  }

  /**
   * Check if comment looks like an attempted move
   */
  private looksLikeMove(body: string): boolean {
    const moveIndicators = [/move\s+\d+/i, /reason:/i, /responds\s+to:/i, /claim/i];

    return moveIndicators.some((pattern) => pattern.test(body));
  }

  /**
   * Validate parsed move data
   */
  private validateParsedMove(move: ParsedMove): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Check move number
    if (!Number.isInteger(move.moveNumber) || move.moveNumber < 1) {
      errors.push('Move number must be a positive integer');
    }

    // Check claim
    if (!move.claim || move.claim.length < 3) {
      errors.push('Claim must be at least 3 characters long');
    }

    if (move.claim.length > 200) {
      errors.push('Claim must be 200 characters or less');
    }

    // Check reason
    if (!move.reason || move.reason.length < 10) {
      errors.push('Reason must be at least 10 characters long');
    }

    if (move.reason.length > 500) {
      errors.push('Reason must be 500 characters or less');
    }

    // Check responds to
    if (!move.respondsTo) {
      errors.push('Must specify what this move responds to');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Parse challenge comments
   */
  parseChallenge(comment: CommentData): {
    isChallenge: boolean;
    challengeData?: any;
    errors: string[];
  } {
    const cleanBody = this.cleanCommentBody(comment.body);
    const challengeMatch = cleanBody.match(this.CHALLENGE_PATTERN);

    if (challengeMatch) {
      return {
        isChallenge: true,
        challengeData: {
          targetMoveNumber: parseInt(challengeMatch[1], 10),
          reason: challengeMatch[2].trim(),
          contradiction: challengeMatch[3].trim(),
          author: comment.author,
          commentId: comment.id,
          submittedAt: comment.created,
        },
        errors: [],
      };
    }

    return {
      isChallenge: false,
      errors: this.looksLikeChallenge(cleanBody)
        ? ['Comment appears to be a challenge but does not match required format']
        : [],
    };
  }

  /**
   * Check if comment looks like a challenge
   */
  private looksLikeChallenge(body: string): boolean {
    return /challenge/i.test(body) && /contradiction/i.test(body);
  }

  /**
   * Convert parsed move to Move object
   */
  createMoveFromParsedData(parsedMove: ParsedMove, comment: CommentData, puzzleId: string): Move {
    return {
      id: `move_${comment.id}`,
      puzzleId,
      moveNumber: parsedMove.moveNumber,
      claim: parsedMove.claim,
      reason: parsedMove.reason,
      respondsTo: parsedMove.respondsTo,
      author: comment.author,
      submittedAt: comment.created,
      status: 'pending',
      votes: {
        upvotes: comment.votes.upvotes,
        downvotes: comment.votes.downvotes,
      },
    };
  }

  /**
   * Monitor comments for updates and edits
   */
  async monitorCommentUpdates(commentIds: string[]): Promise<Map<string, CommentData>> {
    const updatedComments = new Map<string, CommentData>();

    for (const commentId of commentIds) {
      try {
        const votes = await redditService.getCommentVotes(commentId);
        // In a real implementation, you'd also check for comment edits
        // For now, we'll just track vote changes
        updatedComments.set(commentId, {
          id: commentId,
          body: '', // Would need to fetch full comment for body
          author: '',
          created: new Date(),
          votes,
        });
      } catch (error) {
        console.error(`Error monitoring comment ${commentId}:`, error);
      }
    }

    return updatedComments;
  }

  /**
   * Batch process multiple comments for moves
   */
  batchParseComments(comments: CommentData[]): CommentParseResult[] {
    return comments.map((comment) => this.parseComment(comment));
  }

  /**
   * Filter comments to only those containing moves
   */
  filterMoveComments(parseResults: CommentParseResult[]): CommentParseResult[] {
    return parseResults.filter((result) => result.isMove && result.parsedMove?.isValid);
  }

  /**
   * Get move statistics from parsed comments
   */
  getMoveStatistics(parseResults: CommentParseResult[]): {
    totalComments: number;
    validMoves: number;
    invalidMoves: number;
    nonMoveComments: number;
    commonErrors: string[];
  } {
    const stats = {
      totalComments: parseResults.length,
      validMoves: 0,
      invalidMoves: 0,
      nonMoveComments: 0,
      commonErrors: [] as string[],
    };

    const errorCounts = new Map<string, number>();

    parseResults.forEach((result) => {
      if (result.isMove) {
        if (result.parsedMove?.isValid) {
          stats.validMoves++;
        } else {
          stats.invalidMoves++;
          result.errors.forEach((error) => {
            errorCounts.set(error, (errorCounts.get(error) || 0) + 1);
          });
        }
      } else {
        stats.nonMoveComments++;
      }
    });

    // Get most common errors
    stats.commonErrors = Array.from(errorCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([error]) => error);

    return stats;
  }
}

export const commentParser = new CommentParser();
