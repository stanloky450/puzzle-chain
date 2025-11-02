// Import removed as it's not used in this file
import { ErrorDisplay, createGlobalErrorDisplay } from '../components/ErrorDisplay';
import { LoadingIndicator, createLoadingOverlay } from '../components/LoadingIndicator';

export class GlobalErrorHandler {
  private static instance: GlobalErrorHandler;
  private errorDisplay: ErrorDisplay;
  private loadingIndicator: LoadingIndicator;
  private unhandledErrorCount = 0;
  private maxUnhandledErrors = 5;

  private constructor() {
    this.errorDisplay = createGlobalErrorDisplay();
    this.loadingIndicator = createLoadingOverlay(document.body, {
      className: 'global-loading',
      showProgress: true,
      showOperation: true,
    });

    this.setupGlobalErrorHandlers();
  }

  static getInstance(): GlobalErrorHandler {
    if (!GlobalErrorHandler.instance) {
      GlobalErrorHandler.instance = new GlobalErrorHandler();
    }
    return GlobalErrorHandler.instance;
  }

  private setupGlobalErrorHandlers(): void {
    // Handle unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
      console.error('Unhandled promise rejection:', event.reason);
      this.handleUnhandledError(event.reason);
      event.preventDefault(); // Prevent default browser error handling
    });

    // Handle uncaught JavaScript errors
    window.addEventListener('error', (event) => {
      console.error('Uncaught error:', event.error);
      this.handleUnhandledError(event.error);
    });

    // Handle fetch errors globally
    this.interceptFetch();

    // Handle Phaser errors if available
    this.setupPhaserErrorHandling();
  }

  private handleUnhandledError(error: any): void {
    this.unhandledErrorCount++;

    // Prevent error spam
    if (this.unhandledErrorCount > this.maxUnhandledErrors) {
      console.warn('Too many unhandled errors, suppressing further error displays');
      return;
    }

    const errorMessage =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'An unexpected error occurred';

    this.errorDisplay.showError(errorMessage, {
      title: 'Unexpected Error',
      type: 'error',
      dismissible: true,
    });

    // Reset counter after some time
    setTimeout(() => {
      this.unhandledErrorCount = Math.max(0, this.unhandledErrorCount - 1);
    }, 60000); // Reset one error per minute
  }

  private interceptFetch(): void {
    const originalFetch = window.fetch;

    window.fetch = async (...args) => {
      try {
        const response = await originalFetch(...args);

        // Log failed requests for debugging
        if (!response.ok) {
          console.warn(`Fetch failed: ${response.status} ${response.statusText}`, args[0]);
        }

        return response;
      } catch (error) {
        console.error('Fetch error:', error, args[0]);
        throw error;
      }
    };
  }

  private setupPhaserErrorHandling(): void {
    // Wait for Phaser to be available
    const checkPhaser = () => {
      if (typeof window.Phaser !== 'undefined') {
        // Override Phaser's error handling if needed
        const originalError = console.error;
        console.error = (...args) => {
          // Check if this is a Phaser error
          const errorString = args.join(' ');
          if (errorString.includes('Phaser') || errorString.includes('WebGL')) {
            this.handlePhaserError(errorString);
          }
          originalError.apply(console, args);
        };
      } else {
        setTimeout(checkPhaser, 100);
      }
    };
    checkPhaser();
  }

  private handlePhaserError(errorMessage: string): void {
    // Handle specific Phaser errors
    if (errorMessage.includes('WebGL')) {
      this.errorDisplay.showError(
        'Graphics rendering error detected. Try refreshing the page or updating your browser.',
        {
          title: 'Graphics Error',
          type: 'error',
          dismissible: true,
        }
      );
    } else if (errorMessage.includes('Audio')) {
      this.errorDisplay.showError(
        'Audio system error detected. The game will continue without sound.',
        {
          title: 'Audio Error',
          type: 'warning',
          dismissible: true,
        }
      );
    }
  }

  /**
   * Show a global error message
   */
  showError(
    error: Error | string,
    options?: {
      title?: string;
      type?: 'error' | 'warning' | 'info';
      retryAction?: () => void;
    }
  ): void {
    this.errorDisplay.showError(error, {
      ...(options?.title && { title: options.title }),
      type: options?.type || 'error',
      ...(options?.retryAction && { retryAction: options.retryAction }),
      dismissible: true,
    });
  }

  /**
   * Show a global success message
   */
  showSuccess(message: string, title?: string): void {
    this.errorDisplay.showSuccess(message, {
      title: title || 'Success',
      type: 'info',
    });
  }

  /**
   * Show global loading state
   */
  showLoading(operation: string, showProgress = false): void {
    this.loadingIndicator.showLoadingFor(operation, showProgress);
  }

  /**
   * Update global loading progress
   */
  updateProgress(operation: string, progress: number): void {
    this.loadingIndicator.updateProgress(operation, progress);
  }

  /**
   * Hide global loading state
   */
  hideLoading(operation: string): void {
    this.loadingIndicator.hideLoadingFor(operation);
  }

  /**
   * Check application health and connectivity
   */
  async performHealthCheck(): Promise<boolean> {
    try {
      this.showLoading('health-check');

      // Try to reach the API health endpoint
      const response = await fetch('/api/health', {
        method: 'GET',
        cache: 'no-cache',
      });

      if (response.ok) {
        const data = await response.json();
        console.log('Health check passed:', data);
        return true;
      } else {
        throw new Error(`Health check failed: ${response.status}`);
      }
    } catch (error) {
      console.error('Health check failed:', error);
      this.showError(
        'Unable to connect to the game server. Please check your internet connection.',
        {
          title: 'Connection Error',
          type: 'error',
          retryAction: () => this.performHealthCheck(),
        }
      );
      return false;
    } finally {
      this.hideLoading('health-check');
    }
  }

  /**
   * Handle network connectivity changes
   */
  setupConnectivityMonitoring(): void {
    window.addEventListener('online', () => {
      this.showSuccess('Connection restored', 'Back Online');
      this.performHealthCheck();
    });

    window.addEventListener('offline', () => {
      this.showError('Internet connection lost. Some features may not work properly.', {
        title: 'Connection Lost',
        type: 'warning',
      });
    });

    // Initial connectivity check
    if (!navigator.onLine) {
      this.showError('No internet connection detected. Please check your connection.', {
        title: 'Offline',
        type: 'warning',
      });
    }
  }

  /**
   * Report error to monitoring service (if implemented)
   */
  reportError(error: Error, context?: any): void {
    // This could be extended to send errors to a monitoring service
    console.error('Error reported:', error, context);

    // Example: Send to monitoring service
    // fetch('/api/errors/report', {
    //   method: 'POST',
    //   headers: { 'Content-Type': 'application/json' },
    //   body: JSON.stringify({
    //     message: error.message,
    //     stack: error.stack,
    //     context,
    //     timestamp: new Date().toISOString(),
    //     userAgent: navigator.userAgent,
    //     url: window.location.href
    //   })
    // }).catch(() => {}); // Ignore reporting errors
  }

  /**
   * Initialize the global error handler
   */
  static initialize(): GlobalErrorHandler {
    const instance = GlobalErrorHandler.getInstance();
    instance.setupConnectivityMonitoring();

    // Perform initial health check
    setTimeout(() => {
      instance.performHealthCheck();
    }, 1000);

    return instance;
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    this.errorDisplay.destroy();
    this.loadingIndicator.destroy();
  }
}

// Export singleton instance
export const globalErrorHandler = GlobalErrorHandler.getInstance();
