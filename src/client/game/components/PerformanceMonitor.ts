import { PerformanceManager } from '../utils/PerformanceManager.js';

export interface PerformanceMonitorConfig {
  enableRealTimeMonitoring: boolean;
  displayMetrics: boolean;
  autoOptimize: boolean;
  alertThresholds: {
    lowFPS: number;
    highMemory: number;
    slowRender: number;
  };
}

export class PerformanceMonitor {
  private container: HTMLElement;
  private performanceManager: PerformanceManager;
  private config: PerformanceMonitorConfig;
  private metricsDisplay: HTMLElement | null = null;
  private updateInterval: number | null = null;
  private isVisible = false;

  constructor(container: HTMLElement, config: Partial<PerformanceMonitorConfig> = {}) {
    this.container = container;
    this.config = {
      enableRealTimeMonitoring: true,
      displayMetrics: false,
      autoOptimize: true,
      alertThresholds: {
        lowFPS: 30,
        highMemory: 100, // MB
        slowRender: 20, // ms
      },
      ...config,
    };

    this.performanceManager = new PerformanceManager();

    if (this.config.autoOptimize) {
      this.performanceManager.enableAutoOptimization();
    }

    this.setupMonitoring();
  }

  private setupMonitoring(): void {
    if (this.config.enableRealTimeMonitoring) {
      this.startRealTimeMonitoring();
    }

    if (this.config.displayMetrics) {
      this.createMetricsDisplay();
    }

    // Add keyboard shortcut to toggle metrics display
    document.addEventListener('keydown', (event) => {
      if (event.ctrlKey && event.shiftKey && event.key === 'P') {
        this.toggleMetricsDisplay();
      }
    });
  }

  private startRealTimeMonitoring(): void {
    this.updateInterval = window.setInterval(() => {
      this.checkPerformance();
    }, 1000); // Check every second
  }

  private checkPerformance(): void {
    const metrics = this.performanceManager.getMetrics();

    // Check for performance issues
    if (metrics.fps < this.config.alertThresholds.lowFPS) {
      this.handleLowFPS(metrics.fps);
    }

    if (metrics.memoryUsage > this.config.alertThresholds.highMemory) {
      this.handleHighMemory(metrics.memoryUsage);
    }

    if (metrics.renderTime > this.config.alertThresholds.slowRender) {
      this.handleSlowRender(metrics.renderTime);
    }

    // Update metrics display if visible
    if (this.isVisible && this.metricsDisplay) {
      this.updateMetricsDisplay(metrics);
    }
  }

  private handleLowFPS(fps: number): void {
    console.warn(`Low FPS detected: ${fps.toFixed(1)}`);

    // Auto-optimize if enabled
    if (this.config.autoOptimize) {
      this.performanceManager.updateConfig({
        enableTreeOptimization: true,
        enableBatchRendering: true,
        renderBatchSize: Math.max(5, this.performanceManager.getConfig().renderBatchSize * 0.8),
      });
    }

    // Show user notification
    this.showPerformanceAlert('Low FPS detected. Optimizations applied.', 'warning');
  }

  private handleHighMemory(memoryUsage: number): void {
    console.warn(`High memory usage detected: ${memoryUsage.toFixed(1)}MB`);

    // Auto-optimize if enabled
    if (this.config.autoOptimize) {
      this.performanceManager.invalidateCache(); // Clear cache to free memory
      this.performanceManager.updateConfig({
        maxCacheSize: Math.max(100, this.performanceManager.getConfig().maxCacheSize * 0.7),
      });
    }

    // Show user notification
    this.showPerformanceAlert('High memory usage detected. Cache cleared.', 'warning');
  }

  private handleSlowRender(renderTime: number): void {
    console.warn(`Slow render time detected: ${renderTime.toFixed(1)}ms`);

    // Auto-optimize if enabled
    if (this.config.autoOptimize) {
      this.performanceManager.updateConfig({
        enableBatchRendering: true,
        renderBatchSize: Math.max(5, this.performanceManager.getConfig().renderBatchSize * 0.6),
      });
    }

    // Show user notification
    this.showPerformanceAlert('Slow rendering detected. Batch size reduced.', 'info');
  }

  private createMetricsDisplay(): void {
    this.metricsDisplay = document.createElement('div');
    this.metricsDisplay.className = 'performance-metrics-display';
    this.metricsDisplay.style.cssText = `
      position: fixed;
      top: 10px;
      right: 10px;
      background: rgba(0, 0, 0, 0.8);
      color: white;
      padding: 10px;
      border-radius: 5px;
      font-family: monospace;
      font-size: 12px;
      z-index: 10000;
      min-width: 200px;
      display: none;
    `;

    // Add toggle button
    const toggleButton = document.createElement('button');
    toggleButton.textContent = '📊';
    toggleButton.title = 'Toggle Performance Metrics (Ctrl+Shift+P)';
    toggleButton.style.cssText = `
      position: fixed;
      top: 10px;
      right: 220px;
      background: rgba(0, 0, 0, 0.8);
      color: white;
      border: none;
      padding: 5px 10px;
      border-radius: 3px;
      cursor: pointer;
      z-index: 10001;
      font-size: 16px;
    `;

    toggleButton.addEventListener('click', () => {
      this.toggleMetricsDisplay();
    });

    document.body.appendChild(this.metricsDisplay);
    document.body.appendChild(toggleButton);
  }

  private updateMetricsDisplay(metrics: any): void {
    if (!this.metricsDisplay) return;

    const recommendations = this.performanceManager.getOptimizationRecommendations();

    this.metricsDisplay.innerHTML = `
      <div style="font-weight: bold; margin-bottom: 10px;">Performance Metrics</div>
      <div>FPS: ${metrics.fps.toFixed(1)}</div>
      <div>Memory: ${metrics.memoryUsage.toFixed(1)} MB</div>
      <div>Render Time: ${metrics.renderTime.toFixed(1)} ms</div>
      <div>Cache Hit Rate: ${metrics.cacheHitRate.toFixed(1)}%</div>
      <div>Active Components: ${metrics.activeComponents}</div>
      
      ${
        recommendations.length > 0
          ? `
        <div style="margin-top: 10px; font-weight: bold;">Recommendations:</div>
        ${recommendations.map((rec) => `<div style="font-size: 10px; color: #ffeb3b;">• ${rec}</div>`).join('')}
      `
          : ''
      }
      
      <div style="margin-top: 10px; font-size: 10px; color: #888;">
        Press Ctrl+Shift+P to toggle
      </div>
    `;
  }

  private toggleMetricsDisplay(): void {
    if (!this.metricsDisplay) {
      this.createMetricsDisplay();
    }

    this.isVisible = !this.isVisible;
    this.metricsDisplay!.style.display = this.isVisible ? 'block' : 'none';

    if (this.isVisible) {
      // Start updating display
      const updateDisplay = () => {
        if (this.isVisible) {
          const metrics = this.performanceManager.getMetrics();
          this.updateMetricsDisplay(metrics);
          setTimeout(updateDisplay, 1000);
        }
      };
      updateDisplay();
    }
  }

  private showPerformanceAlert(message: string, type: 'info' | 'warning' | 'error'): void {
    const alert = document.createElement('div');
    alert.className = `performance-alert performance-alert-${type}`;
    alert.textContent = message;

    const colors = {
      info: '#2196F3',
      warning: '#FF9800',
      error: '#F44336',
    };

    alert.style.cssText = `
      position: fixed;
      top: 50px;
      right: 10px;
      background: ${colors[type]};
      color: white;
      padding: 10px 15px;
      border-radius: 5px;
      font-size: 14px;
      z-index: 10002;
      max-width: 300px;
      animation: slideIn 0.3s ease-out;
    `;

    // Add slide-in animation
    const style = document.createElement('style');
    style.textContent = `
      @keyframes slideIn {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
      }
      @keyframes slideOut {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100%); opacity: 0; }
      }
    `;
    document.head.appendChild(style);

    document.body.appendChild(alert);

    // Auto-remove after 5 seconds
    setTimeout(() => {
      alert.style.animation = 'slideOut 0.3s ease-in';
      setTimeout(() => {
        if (alert.parentNode) {
          alert.parentNode.removeChild(alert);
        }
      }, 300);
    }, 5000);
  }

  // Public API
  public getMetrics(): any {
    return this.performanceManager.getMetrics();
  }

  public getRecommendations(): string[] {
    return this.performanceManager.getOptimizationRecommendations();
  }

  public enableAutoOptimization(): void {
    this.config.autoOptimize = true;
    this.performanceManager.enableAutoOptimization();
  }

  public disableAutoOptimization(): void {
    this.config.autoOptimize = false;
  }

  public clearCache(): void {
    this.performanceManager.invalidateCache();
    this.showPerformanceAlert('Cache cleared manually', 'info');
  }

  public optimizeForPerformance(): void {
    this.performanceManager.updateConfig({
      enableTreeOptimization: true,
      enableBatchRendering: true,
      maxCacheSize: 200,
      renderBatchSize: 10,
      targetFPS: 60,
    });
    this.showPerformanceAlert('Optimized for performance', 'info');
  }

  public optimizeForQuality(): void {
    this.performanceManager.updateConfig({
      enableTreeOptimization: false,
      enableBatchRendering: false,
      maxCacheSize: 1000,
      renderBatchSize: 50,
      targetFPS: 30,
    });
    this.showPerformanceAlert('Optimized for quality', 'info');
  }

  public updateConfig(newConfig: Partial<PerformanceMonitorConfig>): void {
    this.config = { ...this.config, ...newConfig };

    if (newConfig.enableRealTimeMonitoring !== undefined) {
      if (newConfig.enableRealTimeMonitoring && !this.updateInterval) {
        this.startRealTimeMonitoring();
      } else if (!newConfig.enableRealTimeMonitoring && this.updateInterval) {
        clearInterval(this.updateInterval);
        this.updateInterval = null;
      }
    }
  }

  public destroy(): void {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
    }

    if (this.metricsDisplay && this.metricsDisplay.parentNode) {
      this.metricsDisplay.parentNode.removeChild(this.metricsDisplay);
    }

    this.performanceManager.destroy();
  }
}
