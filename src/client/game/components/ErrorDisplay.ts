import { errorHandler, ValidationError, NetworkError } from '../utils/ErrorHandler';

export interface ErrorDisplayConfig {
  container: HTMLElement;
  autoHide?: boolean;
  autoHideDelay?: number;
  showRetryButton?: boolean;
  className?: string;
}

export interface ErrorDisplayOptions {
  type?: 'error' | 'warning' | 'info';
  title?: string;
  retryAction?: () => void;
  dismissible?: boolean;
}

export class ErrorDisplay {
  private container: HTMLElement;
  private config: ErrorDisplayConfig;
  private currentErrorElement: HTMLElement | null = null;
  private autoHideTimeout: number | null = null;

  constructor(config: ErrorDisplayConfig) {
    this.config = {
      autoHide: true,
      autoHideDelay: 5000,
      showRetryButton: true,
      ...config,
    };
    this.container = config.container;
    this.addStyles();
  }

  /**
   * Show error message
   */
  showError(error: Error | string, options: ErrorDisplayOptions = {}): void {
    this.clearCurrentError();

    const errorMessage =
      typeof error === 'string' ? error : errorHandler.getUserFriendlyMessage(error);

    const errorType = this.determineErrorType(error);
    const finalOptions = {
      type: errorType,
      dismissible: true,
      ...options,
    };

    this.currentErrorElement = this.createErrorElement(errorMessage, finalOptions);
    this.container.appendChild(this.currentErrorElement);

    // Auto-hide if configured
    if (this.config.autoHide && finalOptions.type !== 'error') {
      this.autoHideTimeout = window.setTimeout(() => {
        this.hideError();
      }, this.config.autoHideDelay);
    }

    // Animate in
    requestAnimationFrame(() => {
      if (this.currentErrorElement) {
        this.currentErrorElement.classList.add('show');
      }
    });
  }

  /**
   * Show validation error with detailed feedback
   */
  showValidationError(error: ValidationError): void {
    const suggestions = error.details?.suggestions || [];
    let message = error.message;

    if (suggestions.length > 0) {
      message += '\n\nSuggestions:\n' + suggestions.map((s) => `• ${s}`).join('\n');
    }

    this.showError(message, {
      type: 'warning',
      title: 'Validation Error',
      dismissible: true,
    });
  }

  /**
   * Show network error with retry option
   */
  showNetworkError(error: NetworkError, retryAction?: () => void): void {
    this.showError(error, {
      type: 'error',
      title: 'Connection Error',
      retryAction,
      dismissible: true,
    });
  }

  /**
   * Show success message
   */
  showSuccess(message: string, options: ErrorDisplayOptions = {}): void {
    this.showError(message, {
      ...options,
      type: 'info',
    });
  }

  /**
   * Hide current error
   */
  hideError(): void {
    if (this.currentErrorElement) {
      this.currentErrorElement.classList.remove('show');
      setTimeout(() => {
        this.clearCurrentError();
      }, 300);
    }
  }

  /**
   * Clear current error immediately
   */
  private clearCurrentError(): void {
    if (this.autoHideTimeout) {
      clearTimeout(this.autoHideTimeout);
      this.autoHideTimeout = null;
    }

    if (this.currentErrorElement) {
      this.currentErrorElement.remove();
      this.currentErrorElement = null;
    }
  }

  /**
   * Determine error type from error object
   */
  private determineErrorType(error: Error | string): 'error' | 'warning' | 'info' {
    if (typeof error === 'string') return 'info';

    if (error instanceof ValidationError) return 'warning';
    if (error instanceof NetworkError) return 'error';

    return 'error';
  }

  /**
   * Create error element
   */
  private createErrorElement(message: string, options: ErrorDisplayOptions): HTMLElement {
    const errorDiv = document.createElement('div');
    errorDiv.className = `error-display error-${options.type} ${this.config.className || ''}`;

    const iconMap = {
      error: '⚠️',
      warning: '⚠️',
      info: 'ℹ️',
    };

    const icon = iconMap[options.type || 'error'];
    const title = options.title || (options.type === 'info' ? 'Success' : 'Error');

    errorDiv.innerHTML = `
      <div class="error-content">
        <div class="error-header">
          <span class="error-icon">${icon}</span>
          <span class="error-title">${title}</span>
          ${options.dismissible ? '<button class="error-close" aria-label="Close">×</button>' : ''}
        </div>
        <div class="error-message">${this.formatMessage(message)}</div>
        ${
          options.retryAction && this.config.showRetryButton
            ? '<div class="error-actions"><button class="error-retry">Try Again</button></div>'
            : ''
        }
      </div>
    `;

    // Add event listeners
    if (options.dismissible) {
      const closeButton = errorDiv.querySelector('.error-close');
      closeButton?.addEventListener('click', () => this.hideError());
    }

    if (options.retryAction) {
      const retryButton = errorDiv.querySelector('.error-retry');
      retryButton?.addEventListener('click', () => {
        this.hideError();
        options.retryAction!();
      });
    }

    return errorDiv;
  }

  /**
   * Format message with line breaks
   */
  private formatMessage(message: string): string {
    return message.replace(/\n/g, '<br>');
  }

  /**
   * Add CSS styles
   */
  private addStyles(): void {
    if (document.getElementById('error-display-styles')) return;

    const style = document.createElement('style');
    style.id = 'error-display-styles';
    style.textContent = `
      .error-display {
        position: fixed;
        top: 20px;
        right: 20px;
        max-width: 400px;
        min-width: 300px;
        background: white;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        z-index: 1001;
        transform: translateX(100%);
        opacity: 0;
        transition: all 0.3s ease;
        border-left: 4px solid;
      }

      .error-display.show {
        transform: translateX(0);
        opacity: 1;
      }

      .error-display.error-error {
        border-left-color: #dc3545;
      }

      .error-display.error-warning {
        border-left-color: #ffc107;
      }

      .error-display.error-info {
        border-left-color: #17a2b8;
      }

      .error-content {
        padding: 1rem;
      }

      .error-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 0.5rem;
      }

      .error-icon {
        font-size: 1.2rem;
        margin-right: 0.5rem;
      }

      .error-title {
        font-weight: 600;
        font-size: 1rem;
        flex: 1;
      }

      .error-close {
        background: none;
        border: none;
        font-size: 1.5rem;
        cursor: pointer;
        color: #666;
        padding: 0;
        width: 24px;
        height: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 4px;
      }

      .error-close:hover {
        background: #f0f0f0;
        color: #333;
      }

      .error-message {
        font-size: 0.875rem;
        line-height: 1.4;
        color: #333;
        margin-bottom: 0.5rem;
      }

      .error-actions {
        display: flex;
        justify-content: flex-end;
        margin-top: 1rem;
      }

      .error-retry {
        background: #007bff;
        color: white;
        border: none;
        padding: 0.5rem 1rem;
        border-radius: 4px;
        cursor: pointer;
        font-size: 0.875rem;
        transition: background-color 0.2s;
      }

      .error-retry:hover {
        background: #0056b3;
      }

      .error-retry:active {
        transform: translateY(1px);
      }

      /* Mobile responsive */
      @media (max-width: 480px) {
        .error-display {
          left: 10px;
          right: 10px;
          max-width: none;
          min-width: auto;
          transform: translateY(-100%);
        }

        .error-display.show {
          transform: translateY(0);
        }
      }

      /* Multiple error stacking */
      .error-display:nth-child(2) {
        top: 100px;
      }

      .error-display:nth-child(3) {
        top: 180px;
      }

      .error-display:nth-child(4) {
        top: 260px;
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Cleanup
   */
  destroy(): void {
    this.clearCurrentError();
  }
}

/**
 * Create a global error display instance
 */
export function createGlobalErrorDisplay(): ErrorDisplay {
  return new ErrorDisplay({
    container: document.body,
    autoHide: true,
    autoHideDelay: 5000,
    showRetryButton: true,
  });
}
