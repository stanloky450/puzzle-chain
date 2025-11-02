import { redis } from '@devvit/web/server';
import { Puzzle, PuzzleState, Move } from '../../shared/types/models.js';

export interface CacheConfig {
  puzzleTTL: number; // Time to live in seconds
  stateTTL: number;
  moveTTL: number;
  maxCacheSize: number;
  compressionEnabled: boolean;
  preloadPopularPuzzles: boolean;
}

export interface CacheMetrics {
  hits: number;
  misses: number;
  evictions: number;
  memoryUsage: number;
  hitRate: number;
}

export class PuzzleCache {
  private config: CacheConfig;
  private metrics: CacheMetrics;
  private readonly CACHE_PREFIX = 'cache:';
  private readonly METRICS_KEY = 'cache:metrics';

  constructor(config: Partial<CacheConfig> = {}) {
    this.config = {
      puzzleTTL: 3600, // 1 hour
      stateTTL: 300, // 5 minutes
      moveTTL: 1800, // 30 minutes
      maxCacheSize: 1000,
      compressionEnabled: true,
      preloadPopularPuzzles: true,
      ...config,
    };

    this.metrics = {
      hits: 0,
      misses: 0,
      evictions: 0,
      memoryUsage: 0,
      hitRate: 0,
    };

    this.initializeMetrics();
  }

  private async initializeMetrics(): Promise<void> {
    try {
      const storedMetrics = await redis.get(this.METRICS_KEY);
      if (storedMetrics) {
        this.metrics = JSON.parse(storedMetrics);
      }
    } catch (error) {
      console.error('Failed to initialize cache metrics:', error);
    }
  }

  private async updateMetrics(): Promise<void> {
    this.metrics.hitRate = this.metrics.hits / (this.metrics.hits + this.metrics.misses) || 0;

    try {
      await redis.set(this.METRICS_KEY, JSON.stringify(this.metrics), { ex: 86400 }); // 24 hours
    } catch (error) {
      console.error('Failed to update cache metrics:', error);
    }
  }

  private getCacheKey(type: string, id: string): string {
    return `${this.CACHE_PREFIX}${type}:${id}`;
  }

  private async compressData(data: any): Promise<string> {
    if (!this.config.compressionEnabled) {
      return JSON.stringify(data);
    }

    // Simple compression using JSON.stringify with space removal
    // In production, you might want to use a proper compression library
    const jsonString = JSON.stringify(data);
    return jsonString.replace(/\s+/g, '');
  }

  private async decompressData(compressedData: string): Promise<any> {
    try {
      return JSON.parse(compressedData);
    } catch (error) {
      console.error('Failed to decompress cache data:', error);
      return null;
    }
  }

  // Puzzle caching
  public async cachePuzzle(puzzle: Puzzle): Promise<void> {
    try {
      const key = this.getCacheKey('puzzle', puzzle.id);
      const compressedData = await this.compressData(puzzle);

      await redis.set(key, compressedData, { ex: this.config.puzzleTTL });

      // Add to puzzle index for cleanup
      await redis.sadd(`${this.CACHE_PREFIX}puzzles`, puzzle.id);

      await this.enforceMaxCacheSize('puzzle');
    } catch (error) {
      console.error('Failed to cache puzzle:', error);
    }
  }

  public async getCachedPuzzle(puzzleId: string): Promise<Puzzle | null> {
    try {
      const key = this.getCacheKey('puzzle', puzzleId);
      const cachedData = await redis.get(key);

      if (cachedData) {
        this.metrics.hits++;
        await this.updateMetrics();
        return await this.decompressData(cachedData);
      } else {
        this.metrics.misses++;
        await this.updateMetrics();
        return null;
      }
    } catch (error) {
      console.error('Failed to get cached puzzle:', error);
      this.metrics.misses++;
      await this.updateMetrics();
      return null;
    }
  }

  // Puzzle state caching
  public async cachePuzzleState(state: PuzzleState): Promise<void> {
    try {
      const key = this.getCacheKey('state', state.puzzleId);
      const compressedData = await this.compressData(state);

      await redis.set(key, compressedData, { ex: this.config.stateTTL });

      // Add to state index
      await redis.sadd(`${this.CACHE_PREFIX}states`, state.puzzleId);

      await this.enforceMaxCacheSize('state');
    } catch (error) {
      console.error('Failed to cache puzzle state:', error);
    }
  }

  public async getCachedPuzzleState(puzzleId: string): Promise<PuzzleState | null> {
    try {
      const key = this.getCacheKey('state', puzzleId);
      const cachedData = await redis.get(key);

      if (cachedData) {
        this.metrics.hits++;
        await this.updateMetrics();
        return await this.decompressData(cachedData);
      } else {
        this.metrics.misses++;
        await this.updateMetrics();
        return null;
      }
    } catch (error) {
      console.error('Failed to get cached puzzle state:', error);
      this.metrics.misses++;
      await this.updateMetrics();
      return null;
    }
  }

  // Move caching
  public async cacheMove(move: Move): Promise<void> {
    try {
      const key = this.getCacheKey('move', move.id);
      const compressedData = await this.compressData(move);

      await redis.set(key, compressedData, { ex: this.config.moveTTL });

      // Add to move index
      await redis.sadd(`${this.CACHE_PREFIX}moves`, move.id);

      await this.enforceMaxCacheSize('move');
    } catch (error) {
      console.error('Failed to cache move:', error);
    }
  }

  public async getCachedMove(moveId: string): Promise<Move | null> {
    try {
      const key = this.getCacheKey('move', moveId);
      const cachedData = await redis.get(key);

      if (cachedData) {
        this.metrics.hits++;
        await this.updateMetrics();
        return await this.decompressData(cachedData);
      } else {
        this.metrics.misses++;
        await this.updateMetrics();
        return null;
      }
    } catch (error) {
      console.error('Failed to get cached move:', error);
      this.metrics.misses++;
      await this.updateMetrics();
      return null;
    }
  }

  // Batch operations
  public async cacheMoves(moves: Move[]): Promise<void> {
    const pipeline = redis.multi();

    for (const move of moves) {
      const key = this.getCacheKey('move', move.id);
      const compressedData = await this.compressData(move);
      pipeline.set(key, compressedData, { ex: this.config.moveTTL });
      pipeline.sadd(`${this.CACHE_PREFIX}moves`, move.id);
    }

    try {
      await pipeline.exec();
      await this.enforceMaxCacheSize('move');
    } catch (error) {
      console.error('Failed to batch cache moves:', error);
    }
  }

  public async getCachedMoves(moveIds: string[]): Promise<(Move | null)[]> {
    const pipeline = redis.multi();

    for (const moveId of moveIds) {
      const key = this.getCacheKey('move', moveId);
      pipeline.get(key);
    }

    try {
      const results = await pipeline.exec();
      const moves: (Move | null)[] = [];

      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        if (result && result[1]) {
          this.metrics.hits++;
          moves.push(await this.decompressData(result[1] as string));
        } else {
          this.metrics.misses++;
          moves.push(null);
        }
      }

      await this.updateMetrics();
      return moves;
    } catch (error) {
      console.error('Failed to get cached moves:', error);
      this.metrics.misses += moveIds.length;
      await this.updateMetrics();
      return moveIds.map(() => null);
    }
  }

  // Cache invalidation
  public async invalidatePuzzle(puzzleId: string): Promise<void> {
    try {
      const puzzleKey = this.getCacheKey('puzzle', puzzleId);
      const stateKey = this.getCacheKey('state', puzzleId);

      await redis.del(puzzleKey, stateKey);
      await redis.srem(`${this.CACHE_PREFIX}puzzles`, puzzleId);
      await redis.srem(`${this.CACHE_PREFIX}states`, puzzleId);
    } catch (error) {
      console.error('Failed to invalidate puzzle cache:', error);
    }
  }

  public async invalidateMove(moveId: string): Promise<void> {
    try {
      const key = this.getCacheKey('move', moveId);
      await redis.del(key);
      await redis.srem(`${this.CACHE_PREFIX}moves`, moveId);
    } catch (error) {
      console.error('Failed to invalidate move cache:', error);
    }
  }

  public async invalidatePuzzleState(puzzleId: string): Promise<void> {
    try {
      const key = this.getCacheKey('state', puzzleId);
      await redis.del(key);
      await redis.srem(`${this.CACHE_PREFIX}states`, puzzleId);
    } catch (error) {
      console.error('Failed to invalidate puzzle state cache:', error);
    }
  }

  // Cache management
  private async enforceMaxCacheSize(type: string): Promise<void> {
    try {
      const indexKey = `${this.CACHE_PREFIX}${type}s`;
      const currentSize = await redis.scard(indexKey);

      if (currentSize > this.config.maxCacheSize) {
        const excessCount = currentSize - this.config.maxCacheSize;
        const itemsToRemove = await redis.srandmember(indexKey, excessCount);

        if (itemsToRemove && itemsToRemove.length > 0) {
          const pipeline = redis.multi();

          for (const item of itemsToRemove) {
            const key = this.getCacheKey(type, item);
            pipeline.del(key);
            pipeline.srem(indexKey, item);
          }

          await pipeline.exec();
          this.metrics.evictions += itemsToRemove.length;
          await this.updateMetrics();
        }
      }
    } catch (error) {
      console.error('Failed to enforce cache size limit:', error);
    }
  }

  public async clearCache(): Promise<void> {
    try {
      const pattern = `${this.CACHE_PREFIX}*`;
      const keys = await redis.keys(pattern);

      if (keys.length > 0) {
        await redis.del(...keys);
      }

      this.metrics = {
        hits: 0,
        misses: 0,
        evictions: 0,
        memoryUsage: 0,
        hitRate: 0,
      };

      await this.updateMetrics();
    } catch (error) {
      console.error('Failed to clear cache:', error);
    }
  }

  // Popular puzzles preloading
  public async preloadPopularPuzzles(): Promise<void> {
    if (!this.config.preloadPopularPuzzles) {
      return;
    }

    try {
      // Get list of popular puzzles (this would be based on access patterns)
      const popularPuzzleIds = await this.getPopularPuzzleIds();

      for (const puzzleId of popularPuzzleIds) {
        // Check if already cached
        const cached = await this.getCachedPuzzle(puzzleId);
        if (!cached) {
          // Load from database and cache
          // This would typically call your puzzle service
          console.log(`Preloading puzzle ${puzzleId}`);
        }
      }
    } catch (error) {
      console.error('Failed to preload popular puzzles:', error);
    }
  }

  private async getPopularPuzzleIds(): Promise<string[]> {
    try {
      // This would typically query your analytics or access logs
      // For now, return empty array
      return [];
    } catch (error) {
      console.error('Failed to get popular puzzle IDs:', error);
      return [];
    }
  }

  // Metrics and monitoring
  public async getMetrics(): Promise<CacheMetrics> {
    await this.updateMemoryUsage();
    return { ...this.metrics };
  }

  private async updateMemoryUsage(): Promise<void> {
    try {
      const info = await redis.memory('usage', this.CACHE_PREFIX + '*');
      this.metrics.memoryUsage = info || 0;
    } catch (error) {
      // Memory usage command might not be available in all Redis versions
      this.metrics.memoryUsage = 0;
    }
  }

  public async getCacheStats(): Promise<{
    puzzleCount: number;
    stateCount: number;
    moveCount: number;
    totalKeys: number;
    metrics: CacheMetrics;
  }> {
    try {
      const [puzzleCount, stateCount, moveCount] = await Promise.all([
        redis.scard(`${this.CACHE_PREFIX}puzzles`),
        redis.scard(`${this.CACHE_PREFIX}states`),
        redis.scard(`${this.CACHE_PREFIX}moves`),
      ]);

      const totalKeys = puzzleCount + stateCount + moveCount;
      const metrics = await this.getMetrics();

      return {
        puzzleCount,
        stateCount,
        moveCount,
        totalKeys,
        metrics,
      };
    } catch (error) {
      console.error('Failed to get cache stats:', error);
      return {
        puzzleCount: 0,
        stateCount: 0,
        moveCount: 0,
        totalKeys: 0,
        metrics: this.metrics,
      };
    }
  }

  // Configuration updates
  public updateConfig(newConfig: Partial<CacheConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  public getConfig(): CacheConfig {
    return { ...this.config };
  }
}
