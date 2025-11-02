import { errorHandler, ValidationError, NetworkError } from '../utils/ErrorHandler';
import {
  ApiResponse,
  PuzzleResponse,
  MoveResponse,
  StateResponse,
  CreatePuzzleRequest,
  SubmitMoveRequest,
  ValidateMoveRequest,
  ChallengeMoveRequest,
} from '../../../shared/types/api';

export class ApiService {
  private static instance: ApiService;
  private baseUrl = '/api';

  static getInstance(): ApiService {
    if (!ApiService.instance) {
      ApiService.instance = new ApiService();
    }
    return ApiService.instance;
  }

  /**
   * Create a new puzzle
   */
  async createPuzzle(request: CreatePuzzleRequest): Promise<PuzzleResponse> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/puzzle/create`,
      {
        method: 'POST',
        body: JSON.stringify(request),
      },
      'puzzle creation'
    );

    return response.json();
  }

  /**
   * Get puzzle by ID
   */
  async getPuzzle(puzzleId: string): Promise<PuzzleResponse> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/puzzle/${puzzleId}`,
      { method: 'GET' },
      'puzzle retrieval'
    );

    return response.json();
  }

  /**
   * Update puzzle configuration
   */
  async updatePuzzleConfig(
    puzzleId: string,
    config: Partial<CreatePuzzleRequest['config']>
  ): Promise<PuzzleResponse> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/puzzle/${puzzleId}/config`,
      {
        method: 'PUT',
        body: JSON.stringify(config),
      },
      'puzzle configuration update'
    );

    return response.json();
  }

  /**
   * Submit a new move
   */
  async submitMove(request: SubmitMoveRequest): Promise<MoveResponse> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/move/submit`,
      {
        method: 'POST',
        body: JSON.stringify(request),
      },
      'move submission'
    );

    return response.json();
  }

  /**
   * Validate a move
   */
  async validateMove(request: ValidateMoveRequest): Promise<ApiResponse> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/move/${request.moveId}/validate`,
      {
        method: 'GET',
      },
      'move validation'
    );

    return response.json();
  }

  /**
   * Challenge a move
   */
  async challengeMove(request: ChallengeMoveRequest): Promise<ApiResponse> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/move/${request.moveId}/challenge`,
      {
        method: 'POST',
        body: JSON.stringify(request),
      },
      'move challenge'
    );

    return response.json();
  }

  /**
   * Get all moves for a puzzle
   */
  async getPuzzleMoves(puzzleId: string): Promise<MoveResponse[]> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/moves/${puzzleId}`,
      { method: 'GET' },
      'puzzle moves retrieval'
    );

    const data = await response.json();
    return Array.isArray(data) ? data : data.moves || [];
  }

  /**
   * Get current puzzle state
   */
  async getPuzzleState(puzzleId: string): Promise<StateResponse> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/state/${puzzleId}`,
      { method: 'GET' },
      'puzzle state retrieval'
    );

    return response.json();
  }

  /**
   * Get logical tree structure
   */
  async getLogicalTree(puzzleId: string): Promise<any> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/tree/${puzzleId}`,
      { method: 'GET' },
      'logical tree retrieval'
    );

    return response.json();
  }

  /**
   * Validate solution
   */
  async validateSolution(puzzleId: string, solutionData: any): Promise<ApiResponse> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/solution/${puzzleId}/validate`,
      {
        method: 'POST',
        body: JSON.stringify(solutionData),
      },
      'solution validation'
    );

    return response.json();
  }

  /**
   * Get vote information for moves
   */
  async getVoteInfo(puzzleId: string): Promise<any> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/votes/${puzzleId}`,
      { method: 'GET' },
      'vote information retrieval'
    );

    return response.json();
  }

  /**
   * Parse comments for moves
   */
  async parseComments(puzzleId: string): Promise<any> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/comments/${puzzleId}/parse`,
      { method: 'POST' },
      'comment parsing'
    );

    return response.json();
  }

  /**
   * Get challenge information
   */
  async getChallenges(puzzleId: string): Promise<any> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/challenges/${puzzleId}`,
      { method: 'GET' },
      'challenge information retrieval'
    );

    return response.json();
  }

  /**
   * Resolve a challenge
   */
  async resolveChallenge(challengeId: string, resolution: any): Promise<ApiResponse> {
    const response = await errorHandler.fetchWithErrorHandling(
      `${this.baseUrl}/challenges/${challengeId}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify(resolution),
      },
      'challenge resolution'
    );

    return response.json();
  }

  /**
   * Health check endpoint
   */
  async healthCheck(): Promise<{ status: string; timestamp: number }> {
    try {
      const response = await errorHandler.fetchWithErrorHandling(
        `${this.baseUrl}/health`,
        { method: 'GET' },
        'health check'
      );

      return response.json();
    } catch (error) {
      throw new NetworkError('Service unavailable', 503, { operation: 'health check' });
    }
  }

  /**
   * Batch operation with progress tracking
   */
  async batchOperation<T>(
    operations: (() => Promise<T>)[],
    operationName: string,
    onProgress?: (completed: number, total: number) => void
  ): Promise<T[]> {
    const results: T[] = [];
    const total = operations.length;

    errorHandler.setLoadingState(operationName, {
      isLoading: true,
      operation: operationName,
      progress: 0,
    });

    try {
      for (let i = 0; i < operations.length; i++) {
        const result = await operations[i]();
        results.push(result);

        const progress = ((i + 1) / total) * 100;
        errorHandler.updateLoadingProgress(operationName, progress);

        if (onProgress) {
          onProgress(i + 1, total);
        }
      }

      return results;
    } finally {
      errorHandler.clearLoadingState(operationName);
    }
  }
}

// Export singleton instance
export const apiService = ApiService.getInstance();
