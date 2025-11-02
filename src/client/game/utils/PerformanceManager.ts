import { TreeRenderingOptimizer } from './TreeRenderingOptimizer.js';

export interface PerformanceConfig {
  enableTreeOptimization: boolean;
  enableClientCaching: boolean;
  enableBatchRendering: boolean;
  maxCacheSize: number;
  renderBatchSize: number;
  targetFPS: number;
}

export interface PerformanceMetrics {
  fps: number;
  memoryUsage: number;
  renderTime: number;
  cacheHitRate: number;
  activeComponents: number;
}

export class PerformanceManager {
  private config: PerformanceConfig;
  private treeOptimizer: TreeRenderingOptimizer;
  private clientCache: Map<string, any> = new Map();
  private metrics: PerformanceMetrics;
  private frameCount = 0;
  private lastFrameTime = 0;
  private renderTimes: number[] = [];

  constructor(config: Partial<PerformanceConfig> = {}) {
    this.config = {
      enableTreeOptimization: true,
      enableClientCaching: true,
      enableBatchRendering: true,
      maxCacheSize: 500,
      renderBatchSize: 20,
      targetFPS: 60,
      ...config,
    };

    this.treeOptimizer = new TreeRenderingOptimizer({
      maxVisibleNodes: 100,
      virtualScrolling: true,
      levelOfDetail: true,
      batchSize: this.config.renderBatchSize,
      animationFrameLimit: this.config.targetFPS,
    });

    this.metrics = {
      fps: 0,
      memoryUsage: 0,
      renderTime: 0,
      cacheHitRate: 0,
      activeComponents: 0,
    };

    this.startPerformanceMonitoring();
  }

  // Tree optimization
  public getTreeOptimizer(): TreeRenderingOptimizer {
    return this.treeOptimizer;
  }

  // Client-side caching
  public cacheData(key: string, data: any, ttl: number = 300000): void {
    // 5 minutes default
    if (!this.config.enableClientCaching) {
      return;
    }

    if (this.clientCache.size >= this.config.maxCacheSize) {
      // Remove oldest entries
      const oldestKey = this.clientCache.keys().next().value;
      this.clientCache.delete(oldestKey);
    }

    const cacheEntry = {
      data,
      timestamp: Date.now(),
      ttl,
    };

    this.clientCache.set(key, cacheEntry);
  }

  public getCachedData(key: string): any | null {
    if (!this.config.enableClientCaching) {
      return null;
    }

    const entry = this.clientCache.get(key);
    if (!entry) {
      return null;
    }

    // Check if expired
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.clientCache.delete(key);
      return null;
    }

    return entry.data;
  }

  public invalidateCache(keyPattern?: string): void {
    if (keyPattern) {
      // Remove keys matching pattern
      for (const key of this.clientCache.keys()) {
        if (key.includes(keyPattern)) {
          this.clientCache.delete(key);
        }
      }
    } else {
      // Clear all cache
      this.clientCache.clear();
    }
  }

  // Batch rendering utilities
  public createRenderBatch<T>(
    items: T[],
    renderFunction: (item: T) => void,
    onComplete?: () => void
  ): void {
    if (!this.config.enableBatchRendering) {
      items.forEach(renderFunction);
      onComplete?.();
      return;
    }

    let currentIndex = 0;
    const batchSize = this.config.renderBatchSize;

    const processBatch = () => {
      const endIndex = Math.min(currentIndex + batchSize, items.length);

      for (let i = currentIndex; i < endIndex; i++) {
        renderFunction(items[i]);
      }

      currentIndex = endIndex;

      if (currentIndex < items.length) {
        requestAnimationFrame(processBatch);
      } else {
        onComplete?.();
      }
    };

    requestAnimationFrame(processBatch);
  }

  // Performance monitoring
  private startPerformanceMonitoring(): void {
    const updateMetrics = () => {
      this.updateFPS();
      this.updateMemoryUsage();
      this.updateCacheHitRate();

      requestAnimationFrame(updateMetrics);
    };

    requestAnimationFrame(updateMetrics);
  }

  private updateFPS(): void {
    const now = performance.now();

    if (this.lastFrameTime > 0) {
      const deltaTime = now - this.lastFrameTime;
      this.metrics.fps = 1000 / deltaTime;
    }

    this.lastFrameTime = now;
    this.frameCount++;
  }

  private updateMemoryUsage(): void {
    if ('memory' in performance) {
      const memInfo = (performance as any).memory;
      this.metrics.memoryUsage = memInfo.usedJSHeapSize / 1024 / 1024; // MB
    }
  }

  private updateCacheHitRate(): void {
    // This would be calculated based on cache hits vs misses
    // For now, just estimate based on cache size
    const cacheUtilization = this.clientCache.size / this.config.maxCacheSize;
    this.metrics.cacheHitRate = Math.min(cacheUtilization * 100, 100);
  }

  public recordRenderTime(renderTime: number): void {
    this.renderTimes.push(renderTime);

    // Keep only last 100 measurements
    if (this.renderTimes.length > 100) {
      this.renderTimes.shift();
    }

    // Calculate average
    this.metrics.renderTime = this.renderTimes.reduce((a, b) => a + b, 0) / this.renderTimes.length;
  }

  public getMetrics(): PerformanceMetrics {
    return { ...this.metrics };
  }

  // Optimization recommendations
  public getOptimizationRecommendations(): string[] {
    const recommendations: string[] = [];

    if (this.metrics.fps < this.config.targetFPS * 0.8) {
      recommendations.push(
        'Consider reducing visual complexity or enabling level-of-detail rendering'
      );
    }

    if (this.metrics.memoryUsage > 100) {
      // 100MB
      recommendations.push('Memory usage is high, consider clearing unused caches');
    }

    if (this.metrics.renderTime > 16.67) {
      // 60fps = 16.67ms per frame
      recommendations.push('Render time is high, consider batch rendering or virtualization');
    }

    if (this.metrics.cacheHitRate < 50) {
      recommendations.push('Cache hit rate is low, consider adjusting cache size or TTL');
    }

    if (this.clientCache.size >= this.config.maxCacheSize * 0.9) {
      recommendations.push('Cache is nearly full, consider increasing size or reducing TTL');
    }

    return recommendations;
  }

  // Auto-optimization
  public enableAutoOptimization(): void {
    setInterval(() => {
      this.autoOptimize();
    }, 5000); // Check every 5 seconds
  }

  private autoOptimize(): void {
    const metrics = this.getMetrics();

    // Auto-adjust tree optimization based on performance
    if (metrics.fps < this.config.targetFPS * 0.7) {
      // Performance is poor, increase optimization
      this.treeOptimizer.updateConfig({
        maxVisibleNodes: Math.max(50, this.treeOptimizer.getPerformanceMetrics().cacheSize * 0.8),
        levelOfDetail: true,
        virtualScrolling: true,
      });
    } else if (metrics.fps > this.config.targetFPS * 0.95) {
      // Performance is good, can reduce optimization
      this.treeOptimizer.updateConfig({
        maxVisibleNodes: Math.min(200, this.treeOptimizer.getPerformanceMetrics().cacheSize * 1.2),
        levelOfDetail: false,
      });
    }

    // Auto-adjust cache size based on memory usage
    if (metrics.memoryUsage > 150) {
      // 150MB
      this.config.maxCacheSize = Math.max(100, this.config.maxCacheSize * 0.8);
      this.clearOldCacheEntries();
    } else if (metrics.memoryUsage < 50) {
      // 50MB
      this.config.maxCacheSize = Math.min(1000, this.config.maxCacheSize * 1.2);
    }

    // Auto-adjust batch size based on render time
    if (metrics.renderTime > 20) {
      // 20ms
      this.config.renderBatchSize = Math.max(5, this.config.renderBatchSize * 0.8);
    } else if (metrics.renderTime < 10) {
      // 10ms
      this.config.renderBatchSize = Math.min(50, this.config.renderBatchSize * 1.2);
    }
  }

  private clearOldCacheEntries(): void {
    const now = Date.now();
    const entriesToRemove: string[] = [];

    for (const [key, entry] of this.clientCache) {
      if (now - entry.timestamp > entry.ttl * 0.5) {
        // Remove entries older than half their TTL
        entriesToRemove.push(key);
      }
    }

    entriesToRemove.forEach((key) => this.clientCache.delete(key));
  }

  // Configuration updates
  public updateConfig(newConfig: Partial<PerformanceConfig>): void {
    this.config = { ...this.config, ...newConfig };

    // Update tree optimizer config
    this.treeOptimizer.updateConfig({
      batchSize: this.config.renderBatchSize,
      animationFrameLimit: this.config.targetFPS,
    });
  }

  public getConfig(): PerformanceConfig {
    return { ...this.config };
  }

  // Cleanup
  public destroy(): void {
    this.treeOptimizer.destroy();
    this.clientCache.clear();
  }
}
