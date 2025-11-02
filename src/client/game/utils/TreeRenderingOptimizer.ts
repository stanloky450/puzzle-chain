import { LogicalTreeNode, Branch } from '../../../shared/types/models.js';

export interface RenderingConfig {
  maxVisibleNodes: number;
  virtualScrolling: boolean;
  levelOfDetail: boolean;
  batchSize: number;
  animationFrameLimit: number;
}

export interface ViewportInfo {
  x: number;
  y: number;
  width: number;
  height: number;
  zoom: number;
}

export interface OptimizedNode extends LogicalTreeNode {
  isVisible: boolean;
  renderLevel: 'full' | 'simplified' | 'hidden';
  screenX: number;
  screenY: number;
  bounds: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  };
}

export class TreeRenderingOptimizer {
  private config: RenderingConfig;
  private viewport: ViewportInfo;
  private nodeCache: Map<string, OptimizedNode> = new Map();
  private visibilityCache: Map<string, boolean> = new Map();
  private lastUpdateTime: number = 0;
  private renderQueue: OptimizedNode[] = [];
  private animationFrameId: number | null = null;

  constructor(config: Partial<RenderingConfig> = {}) {
    this.config = {
      maxVisibleNodes: 100,
      virtualScrolling: true,
      levelOfDetail: true,
      batchSize: 20,
      animationFrameLimit: 60,
      ...config,
    };

    this.viewport = {
      x: 0,
      y: 0,
      width: 800,
      height: 600,
      zoom: 1.0,
    };
  }

  public updateViewport(viewport: Partial<ViewportInfo>): void {
    this.viewport = { ...this.viewport, ...viewport };
    this.invalidateVisibilityCache();
  }

  public optimizeTreeForRendering(nodes: LogicalTreeNode[], branches: Branch[]): OptimizedNode[] {
    const startTime = performance.now();

    // Clear old cache entries
    this.cleanupCache(nodes);

    // Calculate node positions and bounds
    const optimizedNodes = this.calculateNodePositions(nodes);

    // Apply visibility culling
    const visibleNodes = this.applyVisibilityCulling(optimizedNodes);

    // Apply level of detail
    const lodNodes = this.applyLevelOfDetail(visibleNodes);

    // Sort by render priority
    const sortedNodes = this.sortByRenderPriority(lodNodes);

    // Limit to max visible nodes
    const finalNodes = sortedNodes.slice(0, this.config.maxVisibleNodes);

    const endTime = performance.now();
    console.log(`Tree optimization took ${endTime - startTime}ms for ${nodes.length} nodes`);

    return finalNodes;
  }

  private calculateNodePositions(nodes: LogicalTreeNode[]): OptimizedNode[] {
    const optimizedNodes: OptimizedNode[] = [];
    const nodeSpacing = { x: 200, y: 100 };
    const levelCounts = new Map<number, number>();

    // Count nodes per level
    nodes.forEach((node) => {
      const count = levelCounts.get(node.depth) || 0;
      levelCounts.set(node.depth, count + 1);
    });

    // Calculate positions
    const levelPositions = new Map<number, number>();

    nodes.forEach((node) => {
      const level = node.depth;
      const positionInLevel = levelPositions.get(level) || 0;
      levelPositions.set(level, positionInLevel + 1);

      const totalNodesInLevel = levelCounts.get(level) || 1;
      const centerOffset = ((totalNodesInLevel - 1) * nodeSpacing.x) / 2;

      const x = positionInLevel * nodeSpacing.x - centerOffset;
      const y = level * nodeSpacing.y;

      const optimizedNode: OptimizedNode = {
        ...node,
        isVisible: true,
        renderLevel: 'full',
        screenX: x,
        screenY: y,
        bounds: {
          left: x - 75,
          right: x + 75,
          top: y - 40,
          bottom: y + 40,
        },
      };

      // Check cache for existing node
      const cached = this.nodeCache.get(node.moveId);
      if (cached) {
        optimizedNode.screenX = cached.screenX;
        optimizedNode.screenY = cached.screenY;
        optimizedNode.bounds = cached.bounds;
      }

      this.nodeCache.set(node.moveId, optimizedNode);
      optimizedNodes.push(optimizedNode);
    });

    return optimizedNodes;
  }

  private applyVisibilityCulling(nodes: OptimizedNode[]): OptimizedNode[] {
    if (!this.config.virtualScrolling) {
      return nodes;
    }

    const viewBounds = {
      left: this.viewport.x - 100, // Add buffer
      right: this.viewport.x + this.viewport.width + 100,
      top: this.viewport.y - 100,
      bottom: this.viewport.y + this.viewport.height + 100,
    };

    return nodes.filter((node) => {
      const isVisible = this.isNodeInViewport(node, viewBounds);

      // Cache visibility result
      this.visibilityCache.set(node.moveId, isVisible);

      node.isVisible = isVisible;
      return isVisible;
    });
  }

  private isNodeInViewport(
    node: OptimizedNode,
    viewBounds: { left: number; right: number; top: number; bottom: number }
  ): boolean {
    return !(
      node.bounds.right < viewBounds.left ||
      node.bounds.left > viewBounds.right ||
      node.bounds.bottom < viewBounds.top ||
      node.bounds.top > viewBounds.bottom
    );
  }

  private applyLevelOfDetail(nodes: OptimizedNode[]): OptimizedNode[] {
    if (!this.config.levelOfDetail) {
      return nodes;
    }

    const zoomLevel = this.viewport.zoom;

    return nodes.map((node) => {
      let renderLevel: 'full' | 'simplified' | 'hidden' = 'full';

      // Determine render level based on zoom and distance from center
      const distanceFromCenter = Math.sqrt(
        Math.pow(node.screenX - this.viewport.x - this.viewport.width / 2, 2) +
          Math.pow(node.screenY - this.viewport.y - this.viewport.height / 2, 2)
      );

      if (zoomLevel < 0.5) {
        renderLevel = 'simplified';
      } else if (zoomLevel < 0.25) {
        renderLevel = 'hidden';
      }

      // Nodes far from center get simplified rendering
      if (distanceFromCenter > 500 && zoomLevel < 1.0) {
        renderLevel = 'simplified';
      }

      return {
        ...node,
        renderLevel,
      };
    });
  }

  private sortByRenderPriority(nodes: OptimizedNode[]): OptimizedNode[] {
    return nodes.sort((a, b) => {
      // Priority factors:
      // 1. Render level (full > simplified > hidden)
      // 2. Distance from viewport center
      // 3. Node importance (accepted moves > pending > rejected)

      const renderLevelPriority = {
        'full': 3,
        'simplified': 2,
        'hidden': 1,
      };

      const statusPriority = {
        'accepted': 3,
        'pending': 2,
        'rejected': 1,
        'challenged': 1,
      };

      const aPriority = renderLevelPriority[a.renderLevel] * 10 + statusPriority[a.move.status];
      const bPriority = renderLevelPriority[b.renderLevel] * 10 + statusPriority[b.move.status];

      if (aPriority !== bPriority) {
        return bPriority - aPriority;
      }

      // Secondary sort by distance from center
      const centerX = this.viewport.x + this.viewport.width / 2;
      const centerY = this.viewport.y + this.viewport.height / 2;

      const aDistance = Math.sqrt(
        Math.pow(a.screenX - centerX, 2) + Math.pow(a.screenY - centerY, 2)
      );
      const bDistance = Math.sqrt(
        Math.pow(b.screenX - centerX, 2) + Math.pow(b.screenY - centerY, 2)
      );

      return aDistance - bDistance;
    });
  }

  private cleanupCache(currentNodes: LogicalTreeNode[]): void {
    const currentNodeIds = new Set(currentNodes.map((n) => n.moveId));

    // Remove cached nodes that no longer exist
    for (const [nodeId] of this.nodeCache) {
      if (!currentNodeIds.has(nodeId)) {
        this.nodeCache.delete(nodeId);
        this.visibilityCache.delete(nodeId);
      }
    }
  }

  private invalidateVisibilityCache(): void {
    this.visibilityCache.clear();
  }

  public startBatchRendering(
    nodes: OptimizedNode[],
    renderCallback: (batch: OptimizedNode[]) => void
  ): void {
    this.renderQueue = [...nodes];
    this.processBatchRender(renderCallback);
  }

  private processBatchRender(renderCallback: (batch: OptimizedNode[]) => void): void {
    if (this.renderQueue.length === 0) {
      return;
    }

    const batch = this.renderQueue.splice(0, this.config.batchSize);
    renderCallback(batch);

    // Schedule next batch
    if (this.renderQueue.length > 0) {
      this.animationFrameId = requestAnimationFrame(() => {
        this.processBatchRender(renderCallback);
      });
    }
  }

  public stopBatchRendering(): void {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.renderQueue = [];
  }

  public getPerformanceMetrics(): {
    cacheSize: number;
    visibilityCacheSize: number;
    lastOptimizationTime: number;
    memoryUsage: number;
  } {
    return {
      cacheSize: this.nodeCache.size,
      visibilityCacheSize: this.visibilityCache.size,
      lastOptimizationTime: this.lastUpdateTime,
      memoryUsage: this.estimateMemoryUsage(),
    };
  }

  private estimateMemoryUsage(): number {
    // Rough estimate of memory usage in bytes
    const nodeSize = 500; // Estimated bytes per cached node
    const visibilitySize = 50; // Estimated bytes per visibility cache entry

    return this.nodeCache.size * nodeSize + this.visibilityCache.size * visibilitySize;
  }

  public updateConfig(newConfig: Partial<RenderingConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.invalidateVisibilityCache();
  }

  public destroy(): void {
    this.stopBatchRendering();
    this.nodeCache.clear();
    this.visibilityCache.clear();
  }
}
