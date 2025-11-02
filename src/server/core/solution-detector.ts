/**
 * Solution detection and validation system for the Collaborative Logic Puzzle game
 * Handles automated solution validation, moderator confirmation, and solution path reconstruction
 */

import { Puzzle, PuzzleState, Move } from '../../shared/types/models.js';
import { ValidateSolutionRequest, ValidateSolutionResponse } from '../../shared/types/api.js';
import { ValidationErrorCode, ValidationResult } from '../../shared/types/validation.js';
import { PuzzleEngine } from './puzzle-engine.js';

export interface SolutionCandidate {
  moveId: string;
  move: Move;
  solutionPath: Move[];
  confidence: number;
  requiresModeratorReview: boolean;
  validationErrors: string[];
}

export interface SolutionPathResult {
  isComplete: boolean;
  path: Move[];
  missingSteps: string[];
  logicalGaps: string[];
}

export class SolutionDetector {
  /**
   * Automatically detects potential solutions in puzzle state
   */
  static detectPotentialSolutions(puzzle: Puzzle, state: PuzzleState): SolutionCandidate[] {
    const candidates: SolutionCandidate[] = [];

    if (puzzle.status !== 'active' || state.isSolved) {
      return candidates;
    }

    // Check main branch for solutions
    const mainBranchCandidates = this.analyzeBranchForSolutions(puzzle, state.acceptedMoves);
    candidates.push(...mainBranchCandidates);

    // Check alternative branches for solutions
    for (const branch of state.branches) {
      if (branch.isActive && branch.moves.length > 0) {
        const branchCandidates = this.analyzeBranchForSolutions(puzzle, branch.moves);
        candidates.push(...branchCandidates);
      }
    }

    // Sort by confidence score
    return candidates.sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Validates a proposed solution against win conditions
   */
  static validateSolution(
    puzzle: Puzzle,
    request: ValidateSolutionRequest
  ): ValidateSolutionResponse {
    try {
      const errors: string[] = [];

      // Basic validation
      if (!request.solutionClaim || request.solutionClaim.trim().length === 0) {
        errors.push('Solution claim cannot be empty');
      }

      if (!request.solutionPath || request.solutionPath.length === 0) {
        errors.push('Solution path cannot be empty');
      }

      if (puzzle.status !== 'active') {
        errors.push('Puzzle is not active');
      }

      if (errors.length > 0) {
        return {
          status: 'error',
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Solution validation failed',
            details: { errors },
          },
        };
      }

      // Reconstruct moves from IDs (this would typically fetch from Redis)
      const solutionMoves = this.reconstructMovesFromIds();

      // Validate solution path integrity
      const pathResult = this.validateSolutionPath(solutionMoves);
      if (!pathResult.isComplete) {
        errors.push(...pathResult.missingSteps);
        errors.push(...pathResult.logicalGaps);
      }

      // Check win condition satisfaction
      const satisfiesWinCondition = this.checkWinConditionSatisfaction(
        puzzle.seed.winCondition,
        request.solutionClaim,
        solutionMoves
      );

      // Check constraint compliance
      const constraintViolations = this.checkConstraintCompliance(
        puzzle.seed.constraints,
        request.solutionClaim,
        solutionMoves
      );

      if (constraintViolations.length > 0) {
        errors.push(...constraintViolations);
      }

      return {
        status: 'success',
        data: {
          isValid: errors.length === 0,
          satisfiesWinCondition,
          completeSolutionPath: solutionMoves,
          ...(errors.length > 0 && { errors }),
        },
      };
    } catch (error) {
      return {
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to validate solution',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      };
    }
  }

  /**
   * Reconstructs complete solution path with logical progression
   */
  static reconstructSolutionPath(
    _puzzle: Puzzle,
    state: PuzzleState,
    targetMoveId: string
  ): SolutionPathResult {
    try {
      // Find the target move
      const targetMove = this.findMoveInState(state, targetMoveId);
      if (!targetMove) {
        return {
          isComplete: false,
          path: [],
          missingSteps: ['Target move not found'],
          logicalGaps: [],
        };
      }

      // Build path backwards from target move
      const pathMoves = this.buildPathToMove(state, targetMove);

      // Validate logical progression
      const validation = this.validateLogicalProgression(pathMoves);

      return {
        isComplete: validation.isValid,
        path: pathMoves,
        missingSteps: validation.missingSteps || [],
        logicalGaps: validation.logicalGaps || [],
      };
    } catch (error) {
      return {
        isComplete: false,
        path: [],
        missingSteps: ['Failed to reconstruct solution path'],
        logicalGaps: [],
      };
    }
  }

  /**
   * Determines if a solution requires moderator review
   */
  static requiresModeratorReview(
    puzzle: Puzzle,
    solutionClaim: string,
    solutionPath: Move[]
  ): { required: boolean; reasons: string[] } {
    const reasons: string[] = [];

    // Complex win conditions require review
    if (this.isComplexWinCondition(puzzle.seed.winCondition)) {
      reasons.push('Complex win condition requires human interpretation');
    }

    // Long solution paths may need review
    if (solutionPath.length > 10) {
      reasons.push('Solution path is lengthy and may require verification');
    }

    // Solutions with branching require review
    const hasBranching = solutionPath.some((move) => move.branchId);
    if (hasBranching) {
      reasons.push('Solution involves alternative reasoning branches');
    }

    // Ambiguous solution claims require review
    if (this.isAmbiguousClaim(solutionClaim)) {
      reasons.push('Solution claim is ambiguous and needs clarification');
    }

    // Solutions with constraint edge cases require review
    const hasConstraintEdgeCases = this.hasConstraintEdgeCases(puzzle.seed.constraints);
    if (hasConstraintEdgeCases) {
      reasons.push('Solution involves constraint edge cases');
    }

    return {
      required: reasons.length > 0,
      reasons,
    };
  }

  /**
   * Marks puzzle as solved and updates state
   */
  static async markPuzzleAsSolved(
    puzzle: Puzzle,
    solutionPath: Move[],
    redis: any
  ): Promise<ValidationResult> {
    try {
      // Update puzzle status
      const solvedPuzzle: Puzzle = {
        ...puzzle,
        status: 'solved',
        solvedAt: new Date(),
      };

      // Update puzzle state
      const puzzleStateKey = `puzzle:${puzzle.id}:state`;
      const currentStateData = await redis.get(puzzleStateKey);

      if (!currentStateData) {
        return {
          isValid: false,
          errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
          message: 'Puzzle state not found',
        };
      }

      const currentState: PuzzleState = JSON.parse(currentStateData);
      const solvedState: PuzzleState = {
        ...currentState,
        isSolved: true,
        solutionPath: solutionPath.map((move) => move.id),
      };

      // Save updated puzzle and state
      await redis.set(`puzzle:${puzzle.id}`, JSON.stringify(solvedPuzzle));
      await redis.set(puzzleStateKey, JSON.stringify(solvedState));

      // Add to solved puzzles index
      await redis.sadd('puzzles:solved', puzzle.id);
      await redis.srem('puzzles:active', puzzle.id);

      return {
        isValid: true,
        message: 'Puzzle marked as solved successfully',
      };
    } catch (error) {
      return {
        isValid: false,
        errorCode: ValidationErrorCode.PUZZLE_NOT_FOUND,
        message: 'Failed to mark puzzle as solved',
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      };
    }
  }

  /**
   * Analyzes a branch for potential solutions
   */
  private static analyzeBranchForSolutions(puzzle: Puzzle, moves: Move[]): SolutionCandidate[] {
    const candidates: SolutionCandidate[] = [];

    for (const move of moves) {
      if (move.status !== 'accepted') continue;

      const confidence = this.calculateSolutionConfidence(
        puzzle.seed.winCondition,
        move.claim,
        moves
      );

      if (confidence > 0.3) {
        // Threshold for potential solution
        const solutionPath = this.buildPathToMove(
          {
            acceptedMoves: moves,
            branches: [],
            puzzleId: puzzle.id,
            currentLogicalState: [],
            remainingGoals: [],
            isSolved: false,
          },
          move
        );
        const reviewRequired = this.requiresModeratorReview(puzzle, move.claim, solutionPath);

        candidates.push({
          moveId: move.id,
          move,
          solutionPath,
          confidence,
          requiresModeratorReview: reviewRequired.required,
          validationErrors: [],
        });
      }
    }

    return candidates;
  }

  /**
   * Calculates confidence score for potential solution
   */
  private static calculateSolutionConfidence(
    winCondition: string,
    claim: string,
    pathMoves: Move[]
  ): number {
    let confidence = 0;

    // Keyword matching with win condition
    const winKeywords = this.extractKeywords(winCondition);
    const claimKeywords = this.extractKeywords(claim);
    const keywordMatch =
      winKeywords.filter((keyword) =>
        claimKeywords.some(
          (claimKeyword) => claimKeyword.includes(keyword) || keyword.includes(claimKeyword)
        )
      ).length / Math.max(winKeywords.length, 1);

    confidence += keywordMatch * 0.4;

    // Solution indicators in claim
    const solutionIndicators = ['therefore', 'thus', 'conclude', 'solution', 'answer', 'result'];
    const hasIndicators = solutionIndicators.some((indicator) =>
      claim.toLowerCase().includes(indicator)
    );
    if (hasIndicators) confidence += 0.2;

    // Path completeness
    const pathCompleteness = Math.min(pathMoves.length / 5, 1); // Assume 5 moves is reasonably complete
    confidence += pathCompleteness * 0.2;

    // Logical progression quality
    const progressionQuality = this.assessLogicalProgression(pathMoves);
    confidence += progressionQuality * 0.2;

    return Math.min(confidence, 1);
  }

  /**
   * Validates solution path integrity
   */
  private static validateSolutionPath(moves: Move[]): SolutionPathResult {
    const missingSteps: string[] = [];
    const logicalGaps: string[] = [];

    if (moves.length === 0) {
      return {
        isComplete: false,
        path: moves,
        missingSteps: ['Solution path is empty'],
        logicalGaps: [],
      };
    }

    // Check logical chain
    let expectedParent = 'root';
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];

      if (!move) {
        logicalGaps.push(`Move ${i + 1} is missing from solution path`);
        continue;
      }

      if (move.respondsTo !== expectedParent) {
        logicalGaps.push(
          `Move ${i + 1} breaks logical chain (responds to ${move.respondsTo}, expected ${expectedParent})`
        );
      }

      expectedParent = move.id;
    }

    // Check for accepted moves
    const nonAcceptedMoves = moves.filter((move) => move.status !== 'accepted');
    if (nonAcceptedMoves.length > 0) {
      missingSteps.push(`${nonAcceptedMoves.length} moves in path are not accepted`);
    }

    return {
      isComplete: missingSteps.length === 0 && logicalGaps.length === 0,
      path: moves,
      missingSteps,
      logicalGaps,
    };
  }

  /**
   * Checks if solution satisfies win condition
   */
  private static checkWinConditionSatisfaction(
    winCondition: string,
    solutionClaim: string,
    solutionPath: Move[]
  ): boolean {
    // Use existing puzzle engine logic
    const result = PuzzleEngine.checkSolution(
      { seed: { winCondition } } as Puzzle,
      solutionClaim,
      solutionPath
    );

    return result.isValid;
  }

  /**
   * Checks constraint compliance
   */
  private static checkConstraintCompliance(
    constraints: string[],
    solutionClaim: string,
    solutionPath: Move[]
  ): string[] {
    const violations: string[] = [];

    // Use existing puzzle engine constraint checking
    const solutionText = solutionClaim.toLowerCase();
    const pathText = solutionPath
      .map((move) => `${move.claim} ${move.reason}`)
      .join(' ')
      .toLowerCase();

    for (const constraint of constraints) {
      const constraintLower = constraint.toLowerCase();

      // Check for violations
      if (this.violatesConstraint(constraintLower, solutionText, pathText)) {
        violations.push(`Solution violates constraint: ${constraint}`);
      }
    }

    return violations;
  }

  /**
   * Finds a move in puzzle state
   */
  private static findMoveInState(state: PuzzleState, moveId: string): Move | null {
    // Check accepted moves
    const acceptedMove = state.acceptedMoves.find((move) => move.id === moveId);
    if (acceptedMove) return acceptedMove;

    // Check branch moves
    for (const branch of state.branches) {
      const branchMove = branch.moves.find((move) => move.id === moveId);
      if (branchMove) return branchMove;
    }

    return null;
  }

  /**
   * Builds path to a specific move
   */
  private static buildPathToMove(state: PuzzleState, targetMove: Move): Move[] {
    const path: Move[] = [];
    let currentMove: Move | null = targetMove;

    while (currentMove && currentMove.respondsTo !== 'root') {
      path.unshift(currentMove);
      const parentMove = this.findMoveInState(state, currentMove.respondsTo);
      if (!parentMove) {
        // Parent move not found, break the chain
        break;
      }
      currentMove = parentMove;
    }

    if (currentMove) {
      path.unshift(currentMove);
    }

    return path;
  }

  /**
   * Validates logical progression of moves
   */
  private static validateLogicalProgression(moves: Move[]): {
    isValid: boolean;
    missingSteps?: string[];
    logicalGaps?: string[];
  } {
    const missingSteps: string[] = [];
    const logicalGaps: string[] = [];

    // Check for logical consistency between consecutive moves
    for (let i = 1; i < moves.length; i++) {
      const prevMove = moves[i - 1];
      const currentMove = moves[i];

      if (!prevMove || !currentMove) {
        logicalGaps.push(`Missing move in solution path at position ${i}`);
        continue;
      }

      // Check if current move logically follows from previous
      const followsLogically = this.checkLogicalConnection(prevMove, currentMove);
      if (!followsLogically) {
        logicalGaps.push(`Move ${i + 1} does not logically follow from move ${i}`);
      }
    }

    return {
      isValid: missingSteps.length === 0 && logicalGaps.length === 0,
      ...(missingSteps.length > 0 && { missingSteps }),
      ...(logicalGaps.length > 0 && { logicalGaps }),
    };
  }

  /**
   * Helper methods
   */
  private static isComplexWinCondition(winCondition: string): boolean {
    const complexIndicators = ['multiple', 'either', 'both', 'all of', 'any of', 'depends on'];
    return complexIndicators.some((indicator) => winCondition.toLowerCase().includes(indicator));
  }

  private static isAmbiguousClaim(claim: string): boolean {
    const ambiguousWords = ['maybe', 'possibly', 'might', 'could be', 'perhaps'];
    return ambiguousWords.some((word) => claim.toLowerCase().includes(word));
  }

  private static hasConstraintEdgeCases(constraints: string[]): boolean {
    // Check for edge cases in constraint interpretation
    return constraints.some(
      (constraint) =>
        constraint.toLowerCase().includes('except') ||
        constraint.toLowerCase().includes('unless') ||
        constraint.toLowerCase().includes('only if')
    );
  }

  private static extractKeywords(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 3)
      .filter(
        (word) =>
          !['that', 'this', 'with', 'from', 'they', 'have', 'will', 'been', 'were'].includes(word)
      );
  }

  private static assessLogicalProgression(moves: Move[]): number {
    if (moves.length < 2) return 0.5;

    let progressionScore = 0;
    for (let i = 1; i < moves.length; i++) {
      const prevMove = moves[i - 1];
      const currentMove = moves[i];

      if (prevMove && currentMove && this.checkLogicalConnection(prevMove, currentMove)) {
        progressionScore += 1;
      }
    }

    return progressionScore / (moves.length - 1);
  }

  private static checkLogicalConnection(prevMove: Move, currentMove: Move): boolean {
    // Simple heuristic: check if current move references concepts from previous move
    const prevConcepts = this.extractKeywords(`${prevMove.claim} ${prevMove.reason}`);
    const currentText = `${currentMove.claim} ${currentMove.reason}`.toLowerCase();

    return prevConcepts.some((concept) => currentText.includes(concept));
  }

  private static violatesConstraint(
    constraint: string,
    solutionText: string,
    pathText: string
  ): boolean {
    // Check for explicit violations
    if (
      constraint.includes('not ') ||
      constraint.includes('cannot') ||
      constraint.includes('must not')
    ) {
      const forbiddenTerms = this.extractForbiddenTerms(constraint);
      return forbiddenTerms.some((term) => solutionText.includes(term) || pathText.includes(term));
    }

    return false;
  }

  private static extractForbiddenTerms(constraint: string): string[] {
    const terms: string[] = [];
    const patterns = [/cannot\s+(\w+)/g, /must\s+not\s+(\w+)/g, /not\s+(\w+)/g];

    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(constraint)) !== null) {
        if (match[1]) {
          terms.push(match[1]);
        }
      }
    }

    return terms;
  }

  private static reconstructMovesFromIds(): Move[] {
    // This is a placeholder - in real implementation, this would fetch moves from Redis
    // For now, return empty array to avoid errors
    return [];
  }
}
