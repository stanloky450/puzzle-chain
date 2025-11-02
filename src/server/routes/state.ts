/**
 * Game state API endpoints
 * Handles puzzle state retrieval, logical tree structure, and solution validation
 */

import express from 'express';
import { redis } from '@devvit/web/server';
import { PuzzleEngine } from '../core/puzzle-engine.js';
import { PuzzleStateManager } from '../core/puzzle-state-manager.js';
import {
  GetPuzzleStateResponse,
  GetLogicalTreeResponse,
  ValidateSolutionRequest,
  ValidateSolutionResponse,
  LogicalTreeNode,
} from '../../shared/types/api.js';
import { Puzzle, Move, PuzzleState, Branch } from '../../shared/types/models.js';

const router = express.Router();

/**
 * GET /api/state/:puzzleId
 * Retrieves current puzzle state including accepted moves and branches
 */
router.get<{ puzzleId: string }, GetPuzzleStateResponse>(
  '/:puzzleId',
  async (req, res): Promise<void> => {
    try {
      const puzzleId = req.params.puzzleId;

      if (!puzzleId) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'MISSING_PUZZLE_ID',
            message: 'Puzzle ID is required',
          },
        });
        return;
      }

      // Verify puzzle exists
      const puzzleKey = `puzzle:${puzzleId}`;
      const puzzleData = await redis.get(puzzleKey);

      if (!puzzleData) {
        res.status(404).json({
          status: 'error',
          error: {
            code: 'PUZZLE_NOT_FOUND',
            message: `Puzzle with ID ${puzzleId} not found`,
          },
        });
        return;
      }

      // Get puzzle state
      const { state, validation } = await PuzzleStateManager.getPuzzleState(puzzleId, redis);

      if (!state) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'STATE_NOT_FOUND',
            message: 'Puzzle state not found',
            details: { error: validation.message },
          },
        });
        return;
      }

      // Convert date strings back to Date objects for moves
      const processedState: PuzzleState = {
        ...state,
        acceptedMoves: state.acceptedMoves.map((move) => ({
          ...move,
          submittedAt: new Date(move.submittedAt),
        })),
        branches: state.branches.map((branch) => ({
          ...branch,
          moves: branch.moves.map((move) => ({
            ...move,
            submittedAt: new Date(move.submittedAt),
          })),
        })),
      };

      res.json({
        status: 'success',
        data: processedState,
      });
    } catch (error) {
      console.error('Error retrieving puzzle state:', error);
      res.status(500).json({
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to retrieve puzzle state',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      });
    }
  }
);

/**
 * GET /api/tree/:puzzleId
 * Retrieves logical tree structure for puzzle visualization
 */
router.get<{ puzzleId: string }, GetLogicalTreeResponse>(
  '/:puzzleId',
  async (req, res): Promise<void> => {
    try {
      const puzzleId = req.params.puzzleId;

      if (!puzzleId) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'MISSING_PUZZLE_ID',
            message: 'Puzzle ID is required',
          },
        });
        return;
      }

      // Retrieve puzzle
      const puzzleKey = `puzzle:${puzzleId}`;
      const puzzleData = await redis.get(puzzleKey);

      if (!puzzleData) {
        res.status(404).json({
          status: 'error',
          error: {
            code: 'PUZZLE_NOT_FOUND',
            message: `Puzzle with ID ${puzzleId} not found`,
          },
        });
        return;
      }

      let puzzle: Puzzle;
      try {
        puzzle = JSON.parse(puzzleData);
        puzzle.createdAt = new Date(puzzle.createdAt);
        if (puzzle.solvedAt) {
          puzzle.solvedAt = new Date(puzzle.solvedAt);
        }
      } catch (parseError) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'DATA_CORRUPTION',
            message: 'Puzzle data is corrupted',
          },
        });
        return;
      }

      // Get puzzle state
      const { state, validation } = await PuzzleStateManager.getPuzzleState(puzzleId, redis);

      if (!state) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'STATE_NOT_FOUND',
            message: 'Puzzle state not found',
            details: { error: validation.message },
          },
        });
        return;
      }

      // Build logical tree structure
      const tree = buildLogicalTree(state.acceptedMoves, state.branches);

      res.json({
        status: 'success',
        data: {
          puzzle,
          tree,
          branches: state.branches,
        },
      });
    } catch (error) {
      console.error('Error retrieving logical tree:', error);
      res.status(500).json({
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to retrieve logical tree',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      });
    }
  }
);

/**
 * POST /api/solution/:puzzleId/validate
 * Validates a proposed solution against the puzzle's win condition
 */
router.post<{ puzzleId: string }, ValidateSolutionResponse, ValidateSolutionRequest>(
  '/:puzzleId/validate',
  async (req, res): Promise<void> => {
    try {
      const puzzleId = req.params.puzzleId;

      if (!puzzleId) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'MISSING_PUZZLE_ID',
            message: 'Puzzle ID is required',
          },
        });
        return;
      }

      if (!req.body || !req.body.solutionClaim || !req.body.solutionPath) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'INVALID_REQUEST',
            message: 'Request must include solutionClaim and solutionPath fields',
          },
        });
        return;
      }

      // Retrieve puzzle
      const puzzleKey = `puzzle:${puzzleId}`;
      const puzzleData = await redis.get(puzzleKey);

      if (!puzzleData) {
        res.status(404).json({
          status: 'error',
          error: {
            code: 'PUZZLE_NOT_FOUND',
            message: `Puzzle with ID ${puzzleId} not found`,
          },
        });
        return;
      }

      let puzzle: Puzzle;
      try {
        puzzle = JSON.parse(puzzleData);
        puzzle.createdAt = new Date(puzzle.createdAt);
        if (puzzle.solvedAt) {
          puzzle.solvedAt = new Date(puzzle.solvedAt);
        }
      } catch (parseError) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'DATA_CORRUPTION',
            message: 'Puzzle data is corrupted',
          },
        });
        return;
      }

      // Get puzzle state
      const { state, validation: stateValidation } = await PuzzleStateManager.getPuzzleState(
        puzzleId,
        redis
      );

      if (!state) {
        res.status(500).json({
          status: 'error',
          error: {
            code: 'STATE_NOT_FOUND',
            message: 'Puzzle state not found',
            details: { error: stateValidation.message },
          },
        });
        return;
      }

      // Validate solution path exists in accepted moves
      const { solutionClaim, solutionPath } = req.body;
      const solutionMoves: Move[] = [];
      const errors: string[] = [];

      for (const moveId of solutionPath) {
        const move = state.acceptedMoves.find((m) => m.id === moveId);
        if (!move) {
          errors.push(`Move with ID ${moveId} not found in accepted moves`);
        } else if (move.status !== 'accepted') {
          errors.push(`Move ${moveId} is not accepted (status: ${move.status})`);
        } else {
          solutionMoves.push(move);
        }
      }

      if (errors.length > 0) {
        res.status(400).json({
          status: 'error',
          error: {
            code: 'INVALID_SOLUTION_PATH',
            message: 'Solution path contains invalid moves',
            details: { errors },
          },
        });
        return;
      }

      // Validate logical progression of solution path
      const pathValidation = validateSolutionPath(solutionMoves);
      if (!pathValidation.isValid) {
        errors.push(...pathValidation.errors);
      }

      // Check solution against win condition using puzzle engine
      const solutionValidation = PuzzleEngine.checkSolution(puzzle, solutionClaim, solutionMoves);

      if (!solutionValidation.isValid) {
        errors.push(solutionValidation.message || 'Solution does not satisfy win condition');
      }

      const isValid = errors.length === 0 && solutionValidation.isValid;

      // If solution is valid, update puzzle status
      if (isValid && puzzle.status === 'active') {
        const solvedPuzzle: Puzzle = {
          ...puzzle,
          status: 'solved',
          solvedAt: new Date(),
        };

        await redis.set(puzzleKey, JSON.stringify(solvedPuzzle));

        // Update puzzle state to mark as solved
        const solvedState: PuzzleState = {
          ...state,
          isSolved: true,
          solutionPath: solutionPath,
        };

        await PuzzleStateManager.savePuzzleState(solvedState, redis);
      }

      res.json({
        status: 'success',
        data: {
          isValid,
          satisfiesWinCondition: solutionValidation.isValid,
          completeSolutionPath: solutionMoves,
          ...(errors.length > 0 && { errors }),
        },
      });
    } catch (error) {
      console.error('Error validating solution:', error);
      res.status(500).json({
        status: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to validate solution',
          details: { error: error instanceof Error ? error.message : 'Unknown error' },
        },
      });
    }
  }
);

/**
 * Builds a logical tree structure from accepted moves and branches
 */
function buildLogicalTree(acceptedMoves: Move[], branches: Branch[]): LogicalTreeNode[] {
  const moveMap = new Map<string, Move>();
  const childrenMap = new Map<string, Move[]>();

  // Process accepted moves
  for (const move of acceptedMoves) {
    moveMap.set(move.id, move);

    const parentId = move.respondsTo === 'root' ? 'root' : move.respondsTo;
    if (!childrenMap.has(parentId)) {
      childrenMap.set(parentId, []);
    }
    childrenMap.get(parentId)!.push(move);
  }

  // Process branch moves
  for (const branch of branches) {
    for (const move of branch.moves) {
      moveMap.set(move.id, move);

      const parentId = move.respondsTo === 'root' ? 'root' : move.respondsTo;
      if (!childrenMap.has(parentId)) {
        childrenMap.set(parentId, []);
      }
      childrenMap.get(parentId)!.push(move);
    }
  }

  // Build tree starting from root
  function buildNode(moveId: string, depth: number): LogicalTreeNode | null {
    const move = moveMap.get(moveId);
    if (!move) return null;

    const children = childrenMap.get(moveId) || [];
    const childNodes = children
      .map((child) => buildNode(child.id, depth + 1))
      .filter((node): node is LogicalTreeNode => node !== null);

    return {
      moveId: move.id,
      move: {
        ...move,
        submittedAt: new Date(move.submittedAt),
      },
      children: childNodes,
      depth,
      ...(move.branchId && { branchId: move.branchId }),
    };
  }

  // Get root-level moves
  const rootMoves = childrenMap.get('root') || [];
  return rootMoves
    .map((move) => buildNode(move.id, 0))
    .filter((node): node is LogicalTreeNode => node !== null);
}

/**
 * Validates that a solution path has logical progression
 */
function validateSolutionPath(moves: Move[]): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (moves.length === 0) {
    errors.push('Solution path cannot be empty');
    return { isValid: false, errors };
  }

  // Check that moves form a logical chain
  for (let i = 1; i < moves.length; i++) {
    const currentMove = moves[i];
    if (!currentMove) continue;

    // Current move should respond to previous move or earlier in the chain
    const respondsToMove = moves.find(
      (m) => m.id === currentMove.respondsTo || m.moveNumber.toString() === currentMove.respondsTo
    );

    if (!respondsToMove && currentMove.respondsTo !== 'root') {
      errors.push(
        `Move ${currentMove.moveNumber} responds to "${currentMove.respondsTo}" which is not in the solution path`
      );
    }
  }

  // Check for logical consistency within the path
  const moveNumbers = moves.map((m) => m.moveNumber);
  const uniqueNumbers = new Set(moveNumbers);

  if (uniqueNumbers.size !== moveNumbers.length) {
    errors.push('Solution path contains duplicate move numbers');
  }

  return { isValid: errors.length === 0, errors };
}

export default router;
