/**
 * Operation monitoring and metrics collection for puzzle engine operations
 */

import { ErrorLogger } from '../middleware/errorHandler.js';

export interface OperationMetrics {
  operationType: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  success: boolean;
  errorCode?: string | undefined;
  errorMessage?: string | undefined;
  metadata?: Record<string, any> | undefined;
}

export interface PerformanceMetrics {
  averageResponseTime: number;
  successRate: number;
  errorRate: number;
  totalOperations: number;
  operationCounts: Record<string, number>;
  errorCounts: Record<string, number>;
  slowOperations: OperationMetrics[];
}

/**
 * Operation monitoring and performance tracking system
 */
export class OperationMonitor {
  private static readonly METRICS_KEY_PREFIX = 'metrics:';
  private static readonly SLOW_OPERATION_THRESHOLD = 1000; // 1 second
  private static readonly MAX_STORED_OPERATIONS = 1000;
  private static readonly METRICS_RETENTION_HOURS = 24;

  /**
   * Starts monitoring an operation
   */
  static startOperation(operationType: string, metadata?: Record<string, any>): string {
    const operationId = `${operationType}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const startTime = Date.now();

    ErrorLogger.debug('Operation started', {
      operationId,
      operationType,
      startTime,
      metadata,
    });

    return operationId;
  }

  /**
   * Completes monitoring an operation
   */
  static async completeOperation(
    operationId: string,
    operationType: string,
    success: boolean,
    redis: any,
    errorCode?: string,
    errorMessage?: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    const endTime = Date.now();
    const startTime = this.extractStartTimeFromId(operationId);
    const duration = endTime - startTime;

    const metrics: OperationMetrics = {
      operationType,
      startTime,
      endTime,
      duration,
      success,
      errorCode,
      errorMessage,
      metadata,
    };

    try {
      // Store individual operation metrics
      await this.storeOperationMetrics(operationId, metrics, redis);

      // Update aggregate metrics
      await this.updateAggregateMetrics(metrics, redis);

      // Log slow operations
      if (duration > this.SLOW_OPERATION_THRESHOLD) {
        ErrorLogger.warn('Slow operation detected', {
          operationId,
          operationType,
          duration,
          threshold: this.SLOW_OPERATION_THRESHOLD,
        });
      }

      // Log operation completion
      ErrorLogger.debug('Operation completed', {
        operationId,
        operationType,
        duration,
        success,
        errorCode,
      });
    } catch (error) {
      const errorInstance = error instanceof Error ? error : new Error(String(error));
      ErrorLogger.error('Failed to store operation metrics', errorInstance, {
        operationId,
        operationType,
      });
    }
  }

  /**
   * Records a failed operation
   */
  static async recordFailure(
    operationId: string,
    operationType: string,
    error: Error,
    redis: any,
    metadata?: Record<string, any>
  ): Promise<void> {
    await this.completeOperation(
      operationId,
      operationType,
      false,
      redis,
      error.name,
      error.message,
      metadata
    );
  }

  /**
   * Gets performance metrics for a specific time period
   */
  static async getPerformanceMetrics(
    redis: any,
    hoursBack: number = 1
  ): Promise<PerformanceMetrics> {
    try {
      const cutoffTime = Date.now() - hoursBack * 60 * 60 * 1000;
      const metricsPattern = `${this.METRICS_KEY_PREFIX}*`;
      const metricsKeys = await redis.keys(metricsPattern);

      const operations: OperationMetrics[] = [];

      for (const key of metricsKeys) {
        try {
          const metricsData = await redis.get(key);
          if (metricsData) {
            const metrics: OperationMetrics = JSON.parse(metricsData);
            if (metrics.startTime >= cutoffTime) {
              operations.push(metrics);
            }
          }
        } catch (parseError) {
          ErrorLogger.warn('Failed to parse metrics data', { key });
        }
      }

      return this.calculatePerformanceMetrics(operations);
    } catch (error) {
      const errorInstance = error instanceof Error ? error : new Error(String(error));
      ErrorLogger.error('Failed to get performance metrics', errorInstance);

      return {
        averageResponseTime: 0,
        successRate: 0,
        errorRate: 0,
        totalOperations: 0,
        operationCounts: {},
        errorCounts: {},
        slowOperations: [],
      };
    }
  }

  /**
   * Gets health status based on recent metrics
   */
  static async getHealthStatus(redis: any): Promise<{
    status: 'healthy' | 'degraded' | 'unhealthy';
    metrics: PerformanceMetrics;
    issues: string[];
  }> {
    const metrics = await this.getPerformanceMetrics(redis, 1);
    const issues: string[] = [];
    let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';

    // Check error rate
    if (metrics.errorRate > 0.1) {
      // 10% error rate
      issues.push(`High error rate: ${(metrics.errorRate * 100).toFixed(1)}%`);
      status = 'degraded';
    }

    if (metrics.errorRate > 0.25) {
      // 25% error rate
      status = 'unhealthy';
    }

    // Check response time
    if (metrics.averageResponseTime > 2000) {
      // 2 seconds
      issues.push(`Slow response time: ${metrics.averageResponseTime}ms`);
      status = status === 'unhealthy' ? 'unhealthy' : 'degraded';
    }

    if (metrics.averageResponseTime > 5000) {
      // 5 seconds
      status = 'unhealthy';
    }

    // Check for slow operations
    if (metrics.slowOperations.length > metrics.totalOperations * 0.1) {
      issues.push(`High number of slow operations: ${metrics.slowOperations.length}`);
      status = status === 'unhealthy' ? 'unhealthy' : 'degraded';
    }

    return { status, metrics, issues };
  }

  /**
   * Cleans up old metrics data
   */
  static async cleanupOldMetrics(redis: any): Promise<void> {
    try {
      const cutoffTime = Date.now() - this.METRICS_RETENTION_HOURS * 60 * 60 * 1000;
      const metricsPattern = `${this.METRICS_KEY_PREFIX}*`;
      const metricsKeys = await redis.keys(metricsPattern);

      let deletedCount = 0;

      for (const key of metricsKeys) {
        try {
          const metricsData = await redis.get(key);
          if (metricsData) {
            const metrics: OperationMetrics = JSON.parse(metricsData);
            if (metrics.startTime < cutoffTime) {
              await redis.del(key);
              deletedCount++;
            }
          }
        } catch (parseError) {
          // Delete corrupted metrics data
          await redis.del(key);
          deletedCount++;
        }
      }

      if (deletedCount > 0) {
        ErrorLogger.info('Cleaned up old metrics', { deletedCount });
      }
    } catch (error) {
      const errorInstance = error instanceof Error ? error : new Error(String(error));
      ErrorLogger.error('Failed to cleanup old metrics', errorInstance);
    }
  }

  /**
   * Creates a monitoring wrapper for async functions
   */
  static monitorAsync<T extends any[], R>(
    operationType: string,
    fn: (...args: T) => Promise<R>,
    redis: any
  ): (...args: T) => Promise<R> {
    return async (...args: T): Promise<R> => {
      const operationId = this.startOperation(operationType, { args: args.length });

      try {
        const result = await fn(...args);
        await this.completeOperation(operationId, operationType, true, redis);
        return result;
      } catch (error) {
        await this.recordFailure(
          operationId,
          operationType,
          error instanceof Error ? error : new Error(String(error)),
          redis
        );
        throw error;
      }
    };
  }

  /**
   * Creates a monitoring wrapper for sync functions
   */
  static monitorSync<T extends any[], R>(
    operationType: string,
    fn: (...args: T) => R,
    redis: any
  ): (...args: T) => R {
    return (...args: T): R => {
      const operationId = this.startOperation(operationType, { args: args.length });

      try {
        const result = fn(...args);
        // Note: We can't await in sync function, so we fire and forget
        this.completeOperation(operationId, operationType, true, redis).catch((err) =>
          ErrorLogger.error('Failed to complete sync operation monitoring', err)
        );
        return result;
      } catch (error) {
        // Fire and forget for sync operations
        this.recordFailure(
          operationId,
          operationType,
          error instanceof Error ? error : new Error(String(error)),
          redis
        ).catch((err) => ErrorLogger.error('Failed to record sync operation failure', err));
        throw error;
      }
    };
  }

  /**
   * Stores individual operation metrics
   */
  private static async storeOperationMetrics(
    operationId: string,
    metrics: OperationMetrics,
    redis: any
  ): Promise<void> {
    const key = `${this.METRICS_KEY_PREFIX}${operationId}`;
    await redis.set(key, JSON.stringify(metrics));

    // Set expiration
    const expirationSeconds = this.METRICS_RETENTION_HOURS * 60 * 60;
    await redis.expire(key, expirationSeconds);
  }

  /**
   * Updates aggregate metrics
   */
  private static async updateAggregateMetrics(
    metrics: OperationMetrics,
    redis: any
  ): Promise<void> {
    const aggregateKey = `${this.METRICS_KEY_PREFIX}aggregate`;

    try {
      const existingData = await redis.get(aggregateKey);
      const aggregate = existingData
        ? JSON.parse(existingData)
        : {
            totalOperations: 0,
            successfulOperations: 0,
            totalDuration: 0,
            operationCounts: {},
            errorCounts: {},
          };

      // Update counters
      aggregate.totalOperations++;
      if (metrics.success) {
        aggregate.successfulOperations++;
      }
      if (metrics.duration) {
        aggregate.totalDuration += metrics.duration;
      }

      // Update operation type counts
      aggregate.operationCounts[metrics.operationType] =
        (aggregate.operationCounts[metrics.operationType] || 0) + 1;

      // Update error counts
      if (metrics.errorCode) {
        aggregate.errorCounts[metrics.errorCode] =
          (aggregate.errorCounts[metrics.errorCode] || 0) + 1;
      }

      await redis.set(aggregateKey, JSON.stringify(aggregate));

      // Set expiration
      const expirationSeconds = this.METRICS_RETENTION_HOURS * 60 * 60;
      await redis.expire(aggregateKey, expirationSeconds);
    } catch (error) {
      const errorInstance = error instanceof Error ? error : new Error(String(error));
      ErrorLogger.error('Failed to update aggregate metrics', errorInstance);
    }
  }

  /**
   * Calculates performance metrics from operations data
   */
  private static calculatePerformanceMetrics(operations: OperationMetrics[]): PerformanceMetrics {
    if (operations.length === 0) {
      return {
        averageResponseTime: 0,
        successRate: 0,
        errorRate: 0,
        totalOperations: 0,
        operationCounts: {},
        errorCounts: {},
        slowOperations: [],
      };
    }

    const successfulOps = operations.filter((op) => op.success);
    const totalDuration = operations
      .filter((op) => op.duration !== undefined)
      .reduce((sum, op) => sum + (op.duration || 0), 0);

    const operationCounts: Record<string, number> = {};
    const errorCounts: Record<string, number> = {};
    const slowOperations: OperationMetrics[] = [];

    for (const op of operations) {
      // Count operations by type
      operationCounts[op.operationType] = (operationCounts[op.operationType] || 0) + 1;

      // Count errors
      if (op.errorCode) {
        errorCounts[op.errorCode] = (errorCounts[op.errorCode] || 0) + 1;
      }

      // Collect slow operations
      if (op.duration && op.duration > this.SLOW_OPERATION_THRESHOLD) {
        slowOperations.push(op);
      }
    }

    return {
      averageResponseTime: operations.length > 0 ? totalDuration / operations.length : 0,
      successRate: operations.length > 0 ? successfulOps.length / operations.length : 0,
      errorRate:
        operations.length > 0 ? (operations.length - successfulOps.length) / operations.length : 0,
      totalOperations: operations.length,
      operationCounts,
      errorCounts,
      slowOperations: slowOperations.sort((a, b) => (b.duration || 0) - (a.duration || 0)),
    };
  }

  /**
   * Extracts start time from operation ID
   */
  private static extractStartTimeFromId(operationId: string): number {
    const parts = operationId.split('_');
    return parts.length >= 2 && parts[1] ? parseInt(parts[1]) : Date.now();
  }
}
