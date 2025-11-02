import { redis } from '@devvit/web/server';

export interface QueryOptimizationConfig {
  batchSize: number;
  pipelineThreshold: number;
  connectionPoolSize: number;
  enableQueryAnalysis: boolean;
  slowQueryThreshold: number; // milliseconds
}

export interface QueryMetrics {
  totalQueries: number;
  slowQueries: number;
  averageResponseTime: number;
  pipelineUsage: number;
  batchOperations: number;
}

export interface OptimizedQuery {
  operation: string;
  key: string;
  args?: any[];
  priority: 'high' | 'medium' | 'low';
}

export class RedisOptimizer {
  private config: QueryOptimizationConfig;
  private metrics: QueryMetrics;
  private queryQueue: OptimizedQuery[] = [];
  private isProcessingQueue = false;
  private slowQueries: Map<string, number> = new Map();

  constructor(config: Partial<QueryOptimizationConfig> = {}) {
    this.config = {
      batchSize: 50,
      pipelineThreshold: 5,
      connectionPoolSize: 10,
      enableQueryAnalysis: true,
      slowQueryThreshold: 100,
      ...config,
    };

    this.metrics = {
      totalQueries: 0,
      slowQueries: 0,
      averageResponseTime: 0,
      pipelineUsage: 0,
      batchOperations: 0,
    };
  }

  // Optimized single operations
  public async optimizedGet(key: string): Promise<string | null> {
    const startTime = performance.now();

    try {
      const result = await redis.get(key);
      await this.recordQueryMetrics('GET', startTime);
      return result;
    } catch (error) {
      await this.recordQueryMetrics('GET', startTime, true);
      throw error;
    }
  }

  public async optimizedSet(
    key: string,
    value: string,
    options?: { ex?: number; px?: number; nx?: boolean; xx?: boolean }
  ): Promise<string | null> {
    const startTime = performance.now();

    try {
      const result = await redis.set(key, value, options);
      await this.recordQueryMetrics('SET', startTime);
      return result;
    } catch (error) {
      await this.recordQueryMetrics('SET', startTime, true);
      throw error;
    }
  }

  public async optimizedHGet(key: string, field: string): Promise<string | null> {
    const startTime = performance.now();

    try {
      const result = await redis.hGet(key, field);
      await this.recordQueryMetrics('HGET', startTime);
      return result;
    } catch (error) {
      await this.recordQueryMetrics('HGET', startTime, true);
      throw error;
    }
  }

  public async optimizedHSet(key: string, field: string, value: string): Promise<number> {
    const startTime = performance.now();

    try {
      const result = await redis.hSet(key, field, value);
      await this.recordQueryMetrics('HSET', startTime);
      return result;
    } catch (error) {
      await this.recordQueryMetrics('HSET', startTime, true);
      throw error;
    }
  }

  // Batch operations
  public async batchGet(keys: string[]): Promise<(string | null)[]> {
    if (keys.length === 0) return [];

    const startTime = performance.now();

    try {
      if (keys.length === 1) {
        const result = await redis.get(keys[0]);
        await this.recordQueryMetrics('GET', startTime);
        return [result];
      }

      // Use pipeline for multiple keys
      const pipeline = redis.multi();
      keys.forEach((key) => pipeline.get(key));

      const results = await pipeline.exec();
      await this.recordQueryMetrics('MGET_PIPELINE', startTime);
      this.metrics.pipelineUsage++;
      this.metrics.batchOperations++;

      return results.map((result) => result[1] as string | null);
    } catch (error) {
      await this.recordQueryMetrics('MGET_PIPELINE', startTime, true);
      throw error;
    }
  }

  public async batchSet(
    operations: Array<{ key: string; value: string; options?: any }>
  ): Promise<void> {
    if (operations.length === 0) return;

    const startTime = performance.now();

    try {
      if (operations.length === 1) {
        await redis.set(operations[0].key, operations[0].value, operations[0].options);
        await this.recordQueryMetrics('SET', startTime);
        return;
      }

      // Use pipeline for multiple operations
      const pipeline = redis.multi();
      operations.forEach((op) => {
        pipeline.set(op.key, op.value, op.options);
      });

      await pipeline.exec();
      await this.recordQueryMetrics('MSET_PIPELINE', startTime);
      this.metrics.pipelineUsage++;
      this.metrics.batchOperations++;
    } catch (error) {
      await this.recordQueryMetrics('MSET_PIPELINE', startTime, true);
      throw error;
    }
  }

  public async batchHGet(key: string, fields: string[]): Promise<(string | null)[]> {
    if (fields.length === 0) return [];

    const startTime = performance.now();

    try {
      if (fields.length === 1) {
        const result = await redis.hGet(key, fields[0]);
        await this.recordQueryMetrics('HGET', startTime);
        return [result];
      }

      const result = await redis.hmGet(key, fields);
      await this.recordQueryMetrics('HMGET', startTime);
      this.metrics.batchOperations++;

      return result;
    } catch (error) {
      await this.recordQueryMetrics('HMGET', startTime, true);
      throw error;
    }
  }

  public async batchHSet(key: string, fieldValues: Record<string, string>): Promise<number> {
    const entries = Object.entries(fieldValues);
    if (entries.length === 0) return 0;

    const startTime = performance.now();

    try {
      if (entries.length === 1) {
        const [field, value] = entries[0];
        const result = await redis.hSet(key, field, value);
        await this.recordQueryMetrics('HSET', startTime);
        return result;
      }

      const result = await redis.hSet(key, fieldValues);
      await this.recordQueryMetrics('HMSET', startTime);
      this.metrics.batchOperations++;

      return result;
    } catch (error) {
      await this.recordQueryMetrics('HMSET', startTime, true);
      throw error;
    }
  }

  // Complex puzzle-specific operations
  public async getPuzzleWithMoves(puzzleId: string): Promise<{
    puzzle: any;
    moves: any[];
    state: any;
  } | null> {
    const startTime = performance.now();

    try {
      const pipeline = redis.multi();

      // Get puzzle data
      pipeline.hGet('puzzles', puzzleId);

      // Get puzzle state
      pipeline.hGet('puzzle-states', puzzleId);

      // Get all moves for this puzzle
      pipeline.lRange(`puzzle-moves:${puzzleId}`, 0, -1);

      const results = await pipeline.exec();
      await this.recordQueryMetrics('PUZZLE_WITH_MOVES', startTime);
      this.metrics.pipelineUsage++;

      if (!results[0][1]) {
        return null; // Puzzle not found
      }

      const puzzle = JSON.parse(results[0][1] as string);
      const state = results[1][1] ? JSON.parse(results[1][1] as string) : null;
      const moveIds = (results[2][1] as string[]) || [];

      // Get move details if there are any
      let moves: any[] = [];
      if (moveIds.length > 0) {
        const movePipeline = redis.multi();
        moveIds.forEach((moveId) => {
          movePipeline.hGet('moves', moveId);
        });

        const moveResults = await movePipeline.exec();
        moves = moveResults
          .map((result) => (result[1] ? JSON.parse(result[1] as string) : null))
          .filter((move) => move !== null);
      }

      return { puzzle, moves, state };
    } catch (error) {
      await this.recordQueryMetrics('PUZZLE_WITH_MOVES', startTime, true);
      throw error;
    }
  }

  public async updatePuzzleState(puzzleId: string, newState: any, newMoves?: any[]): Promise<void> {
    const startTime = performance.now();

    try {
      const pipeline = redis.multi();

      // Update puzzle state
      pipeline.hSet('puzzle-states', puzzleId, JSON.stringify(newState));

      // Add new moves if provided
      if (newMoves && newMoves.length > 0) {
        newMoves.forEach((move) => {
          // Store move data
          pipeline.hSet('moves', move.id, JSON.stringify(move));

          // Add to puzzle's move list
          pipeline.lPush(`puzzle-moves:${puzzleId}`, move.id);
        });
      }

      // Update last modified timestamp
      pipeline.hSet('puzzle-metadata', `${puzzleId}:lastModified`, Date.now().toString());

      await pipeline.exec();
      await this.recordQueryMetrics('UPDATE_PUZZLE_STATE', startTime);
      this.metrics.pipelineUsage++;
    } catch (error) {
      await this.recordQueryMetrics('UPDATE_PUZZLE_STATE', startTime, true);
      throw error;
    }
  }

  // Query queue management
  public queueQuery(query: OptimizedQuery): void {
    this.queryQueue.push(query);

    if (this.queryQueue.length >= this.config.pipelineThreshold && !this.isProcessingQueue) {
      this.processQueryQueue();
    }
  }

  private async processQueryQueue(): Promise<void> {
    if (this.isProcessingQueue || this.queryQueue.length === 0) {
      return;
    }

    this.isProcessingQueue = true;
    const startTime = performance.now();

    try {
      // Sort by priority
      this.queryQueue.sort((a, b) => {
        const priorityOrder = { high: 3, medium: 2, low: 1 };
        return priorityOrder[b.priority] - priorityOrder[a.priority];
      });

      // Process in batches
      while (this.queryQueue.length > 0) {
        const batch = this.queryQueue.splice(0, this.config.batchSize);
        await this.processBatch(batch);
      }

      await this.recordQueryMetrics('QUEUE_PROCESSING', startTime);
    } catch (error) {
      console.error('Error processing query queue:', error);
      await this.recordQueryMetrics('QUEUE_PROCESSING', startTime, true);
    } finally {
      this.isProcessingQueue = false;
    }
  }

  private async processBatch(queries: OptimizedQuery[]): Promise<void> {
    const pipeline = redis.multi();

    queries.forEach((query) => {
      switch (query.operation) {
        case 'GET':
          pipeline.get(query.key);
          break;
        case 'SET':
          pipeline.set(query.key, query.args?.[0], query.args?.[1]);
          break;
        case 'HGET':
          pipeline.hGet(query.key, query.args?.[0]);
          break;
        case 'HSET':
          pipeline.hSet(query.key, query.args?.[0], query.args?.[1]);
          break;
        case 'DEL':
          pipeline.del(query.key);
          break;
        default:
          console.warn(`Unknown query operation: ${query.operation}`);
      }
    });

    await pipeline.exec();
    this.metrics.pipelineUsage++;
    this.metrics.batchOperations++;
  }

  // Performance monitoring
  private async recordQueryMetrics(
    operation: string,
    startTime: number,
    isError = false
  ): Promise<void> {
    if (!this.config.enableQueryAnalysis) {
      return;
    }

    const duration = performance.now() - startTime;
    this.metrics.totalQueries++;

    // Update average response time
    this.metrics.averageResponseTime =
      (this.metrics.averageResponseTime * (this.metrics.totalQueries - 1) + duration) /
      this.metrics.totalQueries;

    // Track slow queries
    if (duration > this.config.slowQueryThreshold) {
      this.metrics.slowQueries++;
      this.slowQueries.set(operation, (this.slowQueries.get(operation) || 0) + 1);
    }

    // Log errors
    if (isError) {
      console.error(`Redis operation ${operation} failed after ${duration}ms`);
    }
  }

  public getMetrics(): QueryMetrics {
    return { ...this.metrics };
  }

  public getSlowQueries(): Map<string, number> {
    return new Map(this.slowQueries);
  }

  public resetMetrics(): void {
    this.metrics = {
      totalQueries: 0,
      slowQueries: 0,
      averageResponseTime: 0,
      pipelineUsage: 0,
      batchOperations: 0,
    };
    this.slowQueries.clear();
  }

  // Connection optimization
  public async optimizeConnection(): Promise<void> {
    try {
      // Ping to ensure connection is alive
      await redis.ping();

      // Set optimal configuration
      await redis.config('SET', 'tcp-keepalive', '60');
      await redis.config('SET', 'timeout', '300');

      console.log('Redis connection optimized');
    } catch (error) {
      console.error('Failed to optimize Redis connection:', error);
    }
  }

  // Memory optimization
  public async analyzeMemoryUsage(): Promise<{
    totalMemory: number;
    usedMemory: number;
    keyCount: number;
    averageKeySize: number;
    recommendations: string[];
  }> {
    try {
      const info = await redis.info('memory');
      const keyCount = await redis.dbSize();

      // Parse memory info (simplified)
      const usedMemory = 0; // Would parse from info string
      const totalMemory = 0; // Would parse from info string

      const recommendations: string[] = [];

      if (keyCount > 10000) {
        recommendations.push('Consider implementing key expiration policies');
      }

      if (usedMemory > totalMemory * 0.8) {
        recommendations.push('Memory usage is high, consider scaling or cleanup');
      }

      return {
        totalMemory,
        usedMemory,
        keyCount,
        averageKeySize: keyCount > 0 ? usedMemory / keyCount : 0,
        recommendations,
      };
    } catch (error) {
      console.error('Failed to analyze memory usage:', error);
      return {
        totalMemory: 0,
        usedMemory: 0,
        keyCount: 0,
        averageKeySize: 0,
        recommendations: ['Unable to analyze memory usage'],
      };
    }
  }

  public updateConfig(newConfig: Partial<QueryOptimizationConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  public getConfig(): QueryOptimizationConfig {
    return { ...this.config };
  }
}
