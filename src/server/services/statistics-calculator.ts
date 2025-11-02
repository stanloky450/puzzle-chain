/**
 * Statistics calculator service for puzzle completion analytics
 * Calculates various metrics about puzzle solving performance
 */

import { Move, Puzzle, PuzzleState } from '../../shared/types/models.js';

export interface CompletionStatistics {
  totalMoves: number;
  solutionPathLength: number;
  timeToSolution: number; // in minutes
  participantCount: number;
  branchesExplored: number;
  challengesResolved: number;
  averageMovesPerParticipant: number;
  mostActiveParticipant: string;
  longestReasoningChain: number;
  totalVotes: number;
  averageVotesPerMove: number;
}

export interface ParticipantStats {
  username: string;
  moveCount: number;
  acceptedMoves: number;
  totalVotes: number;
  averageVotesPerMove: number;
}

export class StatisticsCalculator {
  /**
   * Calculates comprehensive statistics for a completed puzzle
   */
  static calculateCompletionStatistics(
    puzzle: Puzzle,
    puzzleState: PuzzleState,
    solutionPath: Move[]
  ): CompletionStatistics {
    const allMoves = this.getAllMoves(puzzleState);
    const participants = this.getUniqueParticipants(allMoves);
    const participantStats = this.calculateParticipantStats(allMoves);

    // Calculate time to solution
    const timeToSolution = this.calculateTimeToSolution(puzzle, solutionPath);

    // Calculate branches explored
    const branchesExplored = this.countBranchesExplored(puzzleState);

    // Calculate challenges resolved
    const challengesResolved = this.countChallengesResolved(allMoves);

    // Calculate voting statistics
    const votingStats = this.calculateVotingStatistics(allMoves);

    // Find most active participant
    const mostActiveParticipant = this.findMostActiveParticipant(participantStats);

    // Calculate longest reasoning chain
    const longestReasoningChain = this.findLongestReasoningChain(puzzleState);

    return {
      totalMoves: allMoves.length,
      solutionPathLength: solutionPath.length,
      timeToSolution,
      participantCount: participants.length,
      branchesExplored,
      challengesResolved,
      averageMovesPerParticipant:
        participants.length > 0 ? allMoves.length / participants.length : 0,
      mostActiveParticipant,
      longestReasoningChain,
      totalVotes: votingStats.totalVotes,
      averageVotesPerMove: votingStats.averageVotesPerMove,
    };
  }

  /**
   * Calculates detailed participant statistics
   */
  static calculateParticipantStats(moves: Move[]): ParticipantStats[] {
    const participantMap = new Map<string, ParticipantStats>();

    moves.forEach((move) => {
      if (!participantMap.has(move.author)) {
        participantMap.set(move.author, {
          username: move.author,
          moveCount: 0,
          acceptedMoves: 0,
          totalVotes: 0,
          averageVotesPerMove: 0,
        });
      }

      const stats = participantMap.get(move.author)!;
      stats.moveCount++;
      stats.totalVotes += move.votes.upvotes + move.votes.downvotes;

      if (move.status === 'accepted') {
        stats.acceptedMoves++;
      }
    });

    // Calculate averages
    participantMap.forEach((stats) => {
      stats.averageVotesPerMove = stats.moveCount > 0 ? stats.totalVotes / stats.moveCount : 0;
    });

    return Array.from(participantMap.values()).sort((a, b) => b.moveCount - a.moveCount);
  }

  /**
   * Calculates puzzle solving efficiency metrics
   */
  static calculateEfficiencyMetrics(
    _puzzle: Puzzle,
    solutionPath: Move[],
    allMoves: Move[]
  ): {
    solutionEfficiency: number; // percentage of moves that were part of solution
    averageMovesPerStep: number;
    redundantMoves: number;
    backtrackingCount: number;
  } {
    const solutionMoveIds = new Set(solutionPath.map((move) => move.id));
    const solutionMoves = allMoves.filter((move) => solutionMoveIds.has(move.id));

    const solutionEfficiency =
      allMoves.length > 0 ? (solutionMoves.length / allMoves.length) * 100 : 0;
    const redundantMoves = allMoves.length - solutionMoves.length;

    // Calculate backtracking (moves that respond to non-solution moves)
    const backtrackingCount = this.countBacktrackingMoves(allMoves, solutionMoveIds);

    // Average moves per logical step
    const logicalSteps = this.countLogicalSteps(solutionPath);
    const averageMovesPerStep = logicalSteps > 0 ? allMoves.length / logicalSteps : 0;

    return {
      solutionEfficiency,
      averageMovesPerStep,
      redundantMoves,
      backtrackingCount,
    };
  }

  /**
   * Calculates time-based statistics
   */
  static calculateTimeStatistics(
    puzzle: Puzzle,
    moves: Move[]
  ): {
    totalDuration: number; // minutes
    averageTimeBetweenMoves: number; // minutes
    peakActivityPeriod: { start: Date; end: Date; moveCount: number };
    solvingVelocity: number; // moves per hour
  } {
    if (moves.length === 0) {
      return {
        totalDuration: 0,
        averageTimeBetweenMoves: 0,
        peakActivityPeriod: { start: puzzle.createdAt, end: puzzle.createdAt, moveCount: 0 },
        solvingVelocity: 0,
      };
    }

    const sortedMoves = moves.sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
    const firstMove = sortedMoves[0];
    const lastMove = sortedMoves[sortedMoves.length - 1];

    if (!firstMove || !lastMove) {
      return {
        totalDuration: 0,
        averageTimeBetweenMoves: 0,
        peakActivityPeriod: { start: puzzle.createdAt, end: puzzle.createdAt, moveCount: 0 },
        solvingVelocity: 0,
      };
    }

    const totalDuration =
      (lastMove.submittedAt.getTime() - puzzle.createdAt.getTime()) / (1000 * 60);
    const averageTimeBetweenMoves =
      moves.length > 1
        ? (lastMove.submittedAt.getTime() - firstMove.submittedAt.getTime()) /
          (1000 * 60 * (moves.length - 1))
        : 0;

    const peakActivityPeriod = this.findPeakActivityPeriod(moves);
    const solvingVelocity = totalDuration > 0 ? (moves.length / totalDuration) * 60 : 0;

    return {
      totalDuration,
      averageTimeBetweenMoves,
      peakActivityPeriod,
      solvingVelocity,
    };
  }

  /**
   * Generates a summary report of puzzle completion
   */
  static generateCompletionReport(
    puzzle: Puzzle,
    puzzleState: PuzzleState,
    solutionPath: Move[]
  ): {
    basicStats: CompletionStatistics;
    participantStats: ParticipantStats[];
    efficiencyMetrics: ReturnType<typeof StatisticsCalculator.calculateEfficiencyMetrics>;
    timeStatistics: ReturnType<typeof StatisticsCalculator.calculateTimeStatistics>;
    summary: string;
  } {
    const allMoves = this.getAllMoves(puzzleState);

    const basicStats = this.calculateCompletionStatistics(puzzle, puzzleState, solutionPath);
    const participantStats = this.calculateParticipantStats(allMoves);
    const efficiencyMetrics = this.calculateEfficiencyMetrics(puzzle, solutionPath, allMoves);
    const timeStatistics = this.calculateTimeStatistics(puzzle, allMoves);

    const summary = this.generateSummaryText(basicStats, efficiencyMetrics, timeStatistics);

    return {
      basicStats,
      participantStats,
      efficiencyMetrics,
      timeStatistics,
      summary,
    };
  }

  // Private helper methods

  private static getAllMoves(puzzleState: PuzzleState): Move[] {
    const allMoves: Move[] = [...puzzleState.acceptedMoves];

    // Add moves from branches
    puzzleState.branches.forEach((branch) => {
      allMoves.push(...branch.moves);
    });

    return allMoves;
  }

  private static getUniqueParticipants(moves: Move[]): string[] {
    const participants = new Set<string>();
    moves.forEach((move) => participants.add(move.author));
    return Array.from(participants);
  }

  private static calculateTimeToSolution(puzzle: Puzzle, solutionPath: Move[]): number {
    if (solutionPath.length === 0) return 0;

    const lastSolutionMove = solutionPath[solutionPath.length - 1];
    if (!lastSolutionMove) return 0;

    const timeDiff = lastSolutionMove.submittedAt.getTime() - puzzle.createdAt.getTime();
    return timeDiff / (1000 * 60); // Convert to minutes
  }

  private static countBranchesExplored(puzzleState: PuzzleState): number {
    return puzzleState.branches.filter((branch) => branch.moves.length > 0).length;
  }

  private static countChallengesResolved(moves: Move[]): number {
    return moves.filter((move) => move.status === 'challenged').length;
  }

  private static calculateVotingStatistics(moves: Move[]): {
    totalVotes: number;
    averageVotesPerMove: number;
  } {
    const totalVotes = moves.reduce(
      (sum, move) => sum + move.votes.upvotes + move.votes.downvotes,
      0
    );

    const averageVotesPerMove = moves.length > 0 ? totalVotes / moves.length : 0;

    return { totalVotes, averageVotesPerMove };
  }

  private static findMostActiveParticipant(participantStats: ParticipantStats[]): string {
    if (participantStats.length === 0) return 'Unknown';

    return participantStats.reduce((most, current) =>
      current.moveCount > most.moveCount ? current : most
    ).username;
  }

  private static findLongestReasoningChain(puzzleState: PuzzleState): number {
    let maxChainLength = 0;

    // Check main branch
    maxChainLength = Math.max(maxChainLength, puzzleState.acceptedMoves.length);

    // Check alternative branches
    puzzleState.branches.forEach((branch) => {
      maxChainLength = Math.max(maxChainLength, branch.moves.length);
    });

    return maxChainLength;
  }

  private static countBacktrackingMoves(moves: Move[], solutionMoveIds: Set<string>): number {
    return moves.filter((move) => {
      // A move is backtracking if it responds to a non-solution move
      return move.respondsTo !== 'root' && !solutionMoveIds.has(move.respondsTo);
    }).length;
  }

  private static countLogicalSteps(solutionPath: Move[]): number {
    // Count unique logical concepts or claims in the solution path
    const uniqueConcepts = new Set<string>();

    solutionPath.forEach((move) => {
      // Extract key concepts from the claim (simplified)
      const concepts = move.claim
        .toLowerCase()
        .split(/[.,;!?]/)
        .map((s) => s.trim())
        .filter((s) => s.length > 10); // Only consider substantial claims

      concepts.forEach((concept) => uniqueConcepts.add(concept));
    });

    return Math.max(uniqueConcepts.size, solutionPath.length);
  }

  private static findPeakActivityPeriod(moves: Move[]): {
    start: Date;
    end: Date;
    moveCount: number;
  } {
    if (moves.length === 0) {
      const now = new Date();
      return { start: now, end: now, moveCount: 0 };
    }

    // Group moves by hour
    const hourlyActivity = new Map<string, Move[]>();

    moves.forEach((move) => {
      const hour = new Date(move.submittedAt);
      hour.setMinutes(0, 0, 0); // Round to hour
      const hourKey = hour.toISOString();

      if (!hourlyActivity.has(hourKey)) {
        hourlyActivity.set(hourKey, []);
      }
      hourlyActivity.get(hourKey)!.push(move);
    });

    // Find hour with most activity
    let peakHour = '';
    let maxMoves = 0;

    hourlyActivity.forEach((hourMoves, hour) => {
      if (hourMoves.length > maxMoves) {
        maxMoves = hourMoves.length;
        peakHour = hour;
      }
    });

    if (peakHour) {
      const start = new Date(peakHour);
      const end = new Date(start.getTime() + 60 * 60 * 1000); // Add 1 hour
      return { start, end, moveCount: maxMoves };
    }

    // Fallback
    const firstMove = moves[0];
    if (!firstMove) {
      const now = new Date();
      return { start: now, end: now, moveCount: 0 };
    }

    return {
      start: firstMove.submittedAt,
      end: new Date(firstMove.submittedAt.getTime() + 60 * 60 * 1000),
      moveCount: 1,
    };
  }

  private static generateSummaryText(
    basicStats: CompletionStatistics,
    efficiencyMetrics: ReturnType<typeof StatisticsCalculator.calculateEfficiencyMetrics>,
    timeStatistics: ReturnType<typeof StatisticsCalculator.calculateTimeStatistics>
  ): string {
    const hours = Math.floor(basicStats.timeToSolution / 60);
    const minutes = Math.round(basicStats.timeToSolution % 60);
    const timeStr = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;

    return (
      `Puzzle solved in ${timeStr} with ${basicStats.totalMoves} total moves from ${basicStats.participantCount} participants. ` +
      `The solution path contained ${basicStats.solutionPathLength} moves (${efficiencyMetrics.solutionEfficiency.toFixed(1)}% efficiency). ` +
      `${basicStats.branchesExplored} alternative branches were explored, and ${basicStats.challengesResolved} challenges were resolved. ` +
      `Peak activity: ${timeStatistics.peakActivityPeriod.moveCount} moves in one hour. ` +
      `Most active participant: ${basicStats.mostActiveParticipant}.`
    );
  }
}
