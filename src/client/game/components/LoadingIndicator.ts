import { errorHandler, LoadingState } from '../utils/ErrorHandler';

export interface LoadingIndicatorConfig {
  container: HTMLElement;
  showProgress?: boolean;
  showOperation?: boolean;
  className?: string;
}

export class LoadingIndicator {
  private container: HTMLElement;
  private loadingElement: HTMLElement | null = null;
  private config: LoadingIndicatorConfig;
  private activeOperations = new Set<string>();

  constructor(config: LoadingIndicatorConfig) {
    this.config = config;
    this.container = config.container;
    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    window.addEventListener(
      'loadingStateChange',
      this.handleLoadingStateChange.bind(this) as EventListener
    );
  }

  private handleLoadingStateChange(event: Event): void {
    const customEvent = event as CustomEvent;
    const { key, state } = customEvent.detail as { key: string; state: LoadingState };

    if (state.isLoading) {
      this.activeOperations.add(key);
      this.showLoading(state);
    } else {
      this.activeOperations.delete(key);
      if (this.activeOperations.size === 0) {
        this.hideLoading();
      }
    }
  }

  private showLoading(state: LoadingState): void {
    if (!this.loadingElement) {
      this.createLoadingElement();
    }

    if (this.loadingElement) {
      this.updateLoadingContent(state);
      this.loadingElement.style.display = 'flex';
    }
  }

  private hideLoading(): void {
    if (this.loadingElement) {
      this.loadingElement.style.display = 'none';
    }
  }

  private createLoadingElement(): void {
    this.loadingElement = document.createElement('div');
    this.loadingElement.className = `loading-indicator ${this.config.className || ''}`;
    this.loadingElement.innerHTML = `
      <div class="loading-content">
        <div class="loading-spinner"></div>
        <div class="loading-text">Loading...</div>
        ${this.config.showProgress ? '<div class="loading-progress"><div class="loading-progress-bar"></div></div>' : ''}
      </div>
    `;

    // Add styles
    this.addStyles();
    this.container.appendChild(this.loadingElement);
  }

  private updateLoadingContent(state: LoadingState): void {
    if (!this.loadingElement) return;

    const textElement = this.loadingElement.querySelector('.loading-text');
    const progressBar = this.loadingElement.querySelector('.loading-progress-bar') as HTMLElement;

    if (textElement && this.config.showOperation && state.operation) {
      textElement.textContent = `Loading ${state.operation}...`;
    }

    if (progressBar && typeof state.progress === 'number') {
      progressBar.style.width = `${Math.max(0, Math.min(100, state.progress))}%`;
    }
  }

  private addStyles(): void {
    if (document.getElementById('loading-indicator-styles')) return;

    const style = document.createElement('style');
    style.id = 'loading-indicator-styles';
    style.textContent = `
      .loading-indicator {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.7);
        display: none;
        justify-content: center;
        align-items: center;
        z-index: 1000;
        backdrop-filter: blur(2px);
      }

      .loading-content {
        background: white;
        padding: 2rem;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        text-align: center;
        min-width: 200px;
      }

      .loading-spinner {
        width: 40px;
        height: 40px;
        border: 4px solid #f3f3f3;
        border-top: 4px solid #007bff;
        border-radius: 50%;
        animation: spin 1s linear infinite;
        margin: 0 auto 1rem;
      }

      .loading-text {
        font-size: 1rem;
        color: #333;
        margin-bottom: 1rem;
      }

      .loading-progress {
        width: 100%;
        height: 8px;
        background: #f0f0f0;
        border-radius: 4px;
        overflow: hidden;
      }

      .loading-progress-bar {
        height: 100%;
        background: linear-gradient(90deg, #007bff, #0056b3);
        border-radius: 4px;
        transition: width 0.3s ease;
        width: 0%;
      }

      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }

      .loading-indicator.compact .loading-content {
        padding: 1rem;
        min-width: 150px;
      }

      .loading-indicator.compact .loading-spinner {
        width: 24px;
        height: 24px;
        border-width: 3px;
      }

      .loading-indicator.compact .loading-text {
        font-size: 0.875rem;
        margin-bottom: 0.5rem;
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Manually show loading for specific operation
   */
  showLoadingFor(operationName: string, showProgress = false): void {
    const loadingState: LoadingState = {
      isLoading: true,
      operation: operationName,
    };

    if (showProgress) {
      loadingState.progress = 0;
    }

    errorHandler.setLoadingState(operationName, loadingState);
  }

  /**
   * Update progress for specific operation
   */
  updateProgress(operationName: string, progress: number): void {
    errorHandler.updateLoadingProgress(operationName, progress);
  }

  /**
   * Hide loading for specific operation
   */
  hideLoadingFor(operationName: string): void {
    errorHandler.clearLoadingState(operationName);
  }

  /**
   * Cleanup event listeners
   */
  destroy(): void {
    window.removeEventListener(
      'loadingStateChange',
      this.handleLoadingStateChange.bind(this) as EventListener
    );
    if (this.loadingElement) {
      this.loadingElement.remove();
    }
  }
}

/**
 * Create a simple loading overlay for any container
 */
export function createLoadingOverlay(
  container: HTMLElement,
  options: Partial<LoadingIndicatorConfig> = {}
): LoadingIndicator {
  return new LoadingIndicator({
    container,
    showProgress: true,
    showOperation: true,
    ...options,
  });
}
