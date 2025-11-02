import { PuzzleCache } from '../core/puzzle-cache.js';
import { RedisOptimizer } from '../core/redis-optimizer.js';
import { redis } from '@devvit/web/server';
import { Puzzle, PuzzleState, Move } from '../../shared/types/models.js';

export interface PerformanceServiceConfig {
  enableCaching: boolean;
  enableRedisOptimization: boolean;
  enablePreloading: boolean;
  cacheConfig: any;
  redisConfig: any;
}

export class PerformanceService {
  private cache: PuzzleCache;
  private redisOptimizer: RedisOptimizer;
  private config: PerformanceServiceConfig;

  constructor(config: Partial<PerformanceServiceConfig> = {}) {
    this.config = {
      enableCaching: true,
      enableRedisOptimization: true,
      enablePreloading: true,
      cacheConfig: {},
      redisConfig: {},
      ...config,
    };

    this.cache = new PuzzleCache(this.config.cacheConfig);
    this.redisOptimizer = new RedisOptimizer(this.config.redisConfig);

    if (this.config.enablePreloading) {
      this.initializePreloading();
    }
  }

  // Optimized puzzle operations
  public async getPuzzle(puzzleId: string): Promise<Puzzle | null> {
    if (this.config.enableCaching) {
      // Try cache first
      const cached = await this.cache.getCachedPuzzle(puzzleId);
      if (cached) {
        return cached;
      }
    }

    // Fallback to optimized Redis query
    const puzzleData = await this.redisOptimizer.optimizedHGet('puzzles', puzzleId);
    if (!puzzleData) {
      return null;
    }

    const puzzle = JSON.parse(puzzleData);

    // Cache for future requests
    if (this.config.enableCaching) {
      await this.cache.cachePuzzle(puzzle);
    }

    return puzzle;
  }

  public async createPuzzle(puzzleData: any): Promise<Puzzle> {
    // Use optimized Redis operations
    const puzzleId = `puzzle_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const puzzle: Puzzle = {
      id: puzzleId,
      postId: puzzleData.postId || '',
      seed: puzzleData.seed,
      config: puzzleData.config,
      status: 'active',
      createdAt: new Date(),
      ...puzzleData,
    };

    // Store in Redis using optimized operations
    await this.redisOptimizer.optimizedHSet('puzzles', puzzleId, JSON.stringify(puzzle));

    // Cache immediately
    if (this.config.enableCaching) {
      await this.cache.cachePuzzle(puzzle);
    }

    return puzzle;
  }

  public async getPuzzleState(puzzleId: string): Promise<PuzzleState | null> {
    if (this.config.enableCaching) {
      // Try cache first
      const cached = await this.cache.getCachedPuzzleState(puzzleId);
      if (cached) {
        return cached;
      }
    }

    // Use optimized Redis query
    const stateData = await this.redisOptimizer.optimizedHGet('puzzle-states', puzzleId);
    if (!stateData) {
      return null;
    }

    const state = JSON.parse(stateData);

    // Cache for future requests
    if (this.config.enableCaching) {
      await this.cache.cachePuzzleState(state);
    }

    return state;
  }

  public async updatePuzzleState(puzzleId: string, newState: PuzzleState): Promise<void> {
    // Use optimized Redis operations
    await this.redisOptimizer.optimizedHSet('puzzle-states', puzzleId, JSON.stringify(newState));

    // Update cache
    if (this.config.enableCaching) {
      await this.cache.cachePuzzleState(newState);
    }
  }

  // Batch operations for better performance
  public async getPuzzlesWithStates(puzzleIds: string[]): Promise<
    Array<{
      puzzle: Puzzle | null;
      state: PuzzleState | null;
    }>
  > {
    const results: Array<{ puzzle: Puzzle | null; state: PuzzleState | null }> = [];

    if (this.config.enableCaching) {
      // Try to get from cache first
      const cachedPuzzles = await Promise.all(
        puzzleIds.map((id) => this.cache.getCachedPuzzle(id))
      );
      const cachedStates = await Promise.all(
        puzzleIds.map((id) => this.cache.getCachedPuzzleState(id))
      );

      // Check which ones we still need to fetch
      const missingPuzzleIds: string[] = [];
      const missingStateIds: string[] = [];

      for (let i = 0; i < puzzleIds.length; i++) {
        if (!cachedPuzzles[i]) missingPuzzleIds.push(puzzleIds[i]);
        if (!cachedStates[i]) missingStateIds.push(puzzleIds[i]);
      }

      // Batch fetch missing data
      const missingPuzzles =
        missingPuzzleIds.length > 0
          ? await this.redisOptimizer.batchHGet('puzzles', missingPuzzleIds)
          : [];
      const missingStates =
        missingStateIds.length > 0
          ? await this.redisOptimizer.batchHGet('puzzle-states', missingStateIds)
          : [];

      // Combine cached and fetched data
      let missingPuzzleIndex = 0;
      let missingStateIndex = 0;

      for (let i = 0; i < puzzleIds.length; i++) {
        const puzzleId = puzzleIds[i];
        let puzzle = cachedPuzzles[i];
        let state = cachedStates[i];

        if (!puzzle && missingPuzzleIndex < missingPuzzles.length) {
          const puzzleData = missingPuzzles[missingPuzzleIndex++];
          puzzle = puzzleData ? JSON.parse(puzzleData) : null;
          if (puzzle) {
            await this.cache.cachePuzzle(puzzle);
          }
        }

        if (!state && missingStateIndex < missingStates.length) {
          const stateData = missingStates[missingStateIndex++];
          state = stateData ? JSON.parse(stateData) : null;
          if (state) {
            await this.cache.cachePuzzleState(state);
          }
        }

        results.push({ puzzle, state });
      }
    } else {
      // Direct batch fetch without caching
      const puzzleData = await this.redisOptimizer.batchHGet('puzzles', puzzleIds);
      const stateData = await this.redisOptimizer.batchHGet('puzzle-states', puzzleIds);

      for (let i = 0; i < puzzleIds.length; i++) {
        const puzzle = puzzleData[i] ? JSON.parse(puzzleData[i]!) : null;
        const state = stateData[i] ? JSON.parse(stateData[i]!) : null;
        results.push({ puzzle, state });
      }
    }

    return results;
  }

  // Complex optimized operations
  public async getPuzzleWithFullData(puzzleId: string): Promise<{
    puzzle: Puzzle | null;
    state: PuzzleState | null;
    moves: Move[];
  }> {
    // Use the Redis optimizer's complex operation
    const result = await this.redisOptimizer.getPuzzleWithMoves(puzzleId);

    if (!result) {
      return { puzzle: null, state: null, moves: [] };
    }

    // Cache the results
    if (this.config.enableCaching) {
      if (result.puzzle) {
        await this.cache.cachePuzzle(result.puzzle);
      }
      if (result.state) {
        await this.cache.cachePuzzleState(result.state);
      }
      if (result.moves.length > 0) {
        await this.cache.cacheMoves(result.moves);
      }
    }

    return {
      puzzle: result.puzzle,
      state: result.state,
      moves: result.moves,
    };
  }

  // Cache management
  public async invalidatePuzzleCache(puzzleId: string): Promise<void> {
    if (this.config.enableCaching) {
      await this.cache.invalidatePuzzle(puzzleId);
    }
  }

  public async preloadPopularPuzzles(): Promise<void> {
    if (this.config.enablePreloading && this.config.enableCaching) {
      await this.cache.preloadPopularPuzzles();
    }
  }

  // Performance monitoring
  public async getPerformanceMetrics(): Promise<{
    cache: any;
    redis: any;
    recommendations: string[];
  }> {
    const cacheStats = this.config.enableCaching ? await this.cache.getCacheStats() : null;

    const redisMetrics = this.config.enableRedisOptimization
      ? this.redisOptimizer.getMetrics()
      : null;

    const recommendations: string[] = [];

    if (cacheStats && cacheStats.metrics.hitRate < 0.7) {
      recommendations.push('Cache hit rate is low, consider increasing cache TTL or size');
    }

    if (redisMetrics && redisMetrics.slowQueries > redisMetrics.totalQueries * 0.1) {
      recommendations.push('High number of slow Redis queries, consider optimization');
    }

    if (redisMetrics && redisMetrics.pipelineUsage < redisMetrics.totalQueries * 0.3) {
      recommendations.push('Low pipeline usage, consider batching more operations');
    }

    return {
      cache: cacheStats,
      redis: redisMetrics,
      recommendations,
    };
  }

  // Optimization utilities
  public async optimizeForHighLoad(): Promise<void> {
    // Increase cache sizes
    this.cache.updateConfig({
      puzzleTTL: 7200, // 2 hours
      stateTTL: 600, // 10 minutes
      maxCacheSize: 2000,
    });

    // Optimize Redis configuration
    this.redisOptimizer.updateConfig({
      batchSize: 100,
      pipelineThreshold: 3,
    });

    // Preload popular content
    await this.preloadPopularPuzzles();
  }

  public async optimizeForLowMemory(): Promise<void> {
    // Reduce cache sizes
    this.cache.updateConfig({
      puzzleTTL: 1800, // 30 minutes
      stateTTL: 180, // 3 minutes
      maxCacheSize: 200,
    });

    // Clear current cache
    await this.cache.clearCache();

    // Optimize Redis for memory
    this.redisOptimizer.updateConfig({
      batchSize: 20,
      enableQueryAnalysis: false,
    });
  }

  // Initialization
  private async initializePreloading(): Promise<void> {
    // Wait a bit before starting preloading to avoid startup conflicts
    setTimeout(async () => {
      try {
        await this.preloadPopularPuzzles();
        console.log('Popular puzzles preloaded successfully');
      } catch (error) {
        console.error('Failed to preload popular puzzles:', error);
      }
    }, 5000);
  }

  // Configuration updates
  public updateConfig(newConfig: Partial<PerformanceServiceConfig>): void {
    this.config = { ...this.config, ...newConfig };

    if (newConfig.cacheConfig) {
      this.cache.updateConfig(newConfig.cacheConfig);
    }

    if (newConfig.redisConfig) {
      this.redisOptimizer.updateConfig(newConfig.redisConfig);
    }
  }

  public getConfig(): PerformanceServiceConfig {
    return { ...this.config };
  }
}
