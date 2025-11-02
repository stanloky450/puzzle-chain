// Error types are defined locally in this file

export interface RetryConfig {
  maxAttempts: number;
  baseDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
}

export interface LoadingState {
  isLoading: boolean;
  operation?: string;
  progress?: number;
}

export class ErrorHandler {
  private static instance: ErrorHandler;
  private loadingStates = new Map<string, LoadingState>();
  private retryConfig: RetryConfig = {
    maxAttempts: 3,
    baseDelay: 1000,
    maxDelay: 10000,
    backoffMultiplier: 2,
  };

  static getInstance(): ErrorHandler {
    if (!ErrorHandler.instance) {
      ErrorHandler.instance = new ErrorHandler();
    }
    return ErrorHandler.instance;
  }

  /**
   * Execute API call with automatic retry logic and error handling
   */
  async executeWithRetry<T>(
    operation: () => Promise<T>,
    operationName: string,
    config?: Partial<RetryConfig>
  ): Promise<T> {
    const finalConfig = { ...this.retryConfig, ...config };
    let lastError: Error;

    this.setLoadingState(operationName, { isLoading: true, operation: operationName });

    for (let attempt = 1; attempt <= finalConfig.maxAttempts; attempt++) {
      try {
        const result = await operation();
        this.clearLoadingState(operationName);
        return result;
      } catch (error) {
        lastError = error as Error;

        if (attempt === finalConfig.maxAttempts) {
          break;
        }

        // Don't retry on validation errors or client errors (4xx)
        if (this.isNonRetryableError(error)) {
          break;
        }

        const delay = Math.min(
          finalConfig.baseDelay * Math.pow(finalConfig.backoffMultiplier, attempt - 1),
          finalConfig.maxDelay
        );

        await this.delay(delay);
      }
    }

    this.clearLoadingState(operationName);
    throw this.enhanceError(lastError!, operationName);
  }

  /**
   * Handle API fetch with comprehensive error handling
   */
  async fetchWithErrorHandling(
    url: string,
    options: RequestInit = {},
    operationName: string
  ): Promise<Response> {
    return this.executeWithRetry(async () => {
      const response = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
      });

      if (!response.ok) {
        const errorData = await this.parseErrorResponse(response);
        throw new NetworkError(
          errorData.message || `HTTP ${response.status}: ${response.statusText}`,
          response.status,
          errorData
        );
      }

      return response;
    }, operationName);
  }

  /**
   * Parse error response from API
   */
  private async parseErrorResponse(
    response: Response
  ): Promise<{ code: string; message: string; details?: any }> {
    try {
      const data = await response.json();
      return data.error || data;
    } catch {
      return {
        code: `HTTP_${response.status}`,
        message: response.statusText || 'Unknown error occurred',
      };
    }
  }

  /**
   * Check if error should not be retried
   */
  private isNonRetryableError(error: any): boolean {
    if (error instanceof NetworkError) {
      // Don't retry client errors (4xx) except for 408, 429
      return (
        error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429
      );
    }

    if (error instanceof ValidationError) {
      return true;
    }

    return false;
  }

  /**
   * Enhance error with additional context
   */
  private enhanceError(error: Error, operationName: string): Error {
    if (error instanceof NetworkError || error instanceof ValidationError) {
      return error;
    }

    // Network connectivity issues
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      return new NetworkError(
        'Network connection failed. Please check your internet connection.',
        0,
        { operation: operationName }
      );
    }

    // Timeout errors
    if (error.name === 'AbortError' || error.message.includes('timeout')) {
      return new NetworkError('Request timed out. Please try again.', 408, {
        operation: operationName,
      });
    }

    return new ApplicationError(
      `An unexpected error occurred during ${operationName}: ${error.message}`,
      { originalError: error.message, operation: operationName }
    );
  }

  /**
   * Get user-friendly error message
   */
  getUserFriendlyMessage(error: Error): string {
    if (error instanceof ValidationError) {
      return this.formatValidationError(error);
    }

    if (error instanceof NetworkError) {
      return this.formatNetworkError(error);
    }

    if (error instanceof ApplicationError) {
      return error.message;
    }

    return 'An unexpected error occurred. Please try again.';
  }

  /**
   * Format validation error for user display
   */
  private formatValidationError(error: ValidationError): string {
    if (error.details?.suggestions?.length) {
      return `${error.message}\n\nSuggestions:\n${error.details.suggestions.map((s: string) => `• ${s}`).join('\n')}`;
    }
    return error.message;
  }

  /**
   * Format network error for user display
   */
  private formatNetworkError(error: NetworkError): string {
    switch (error.status) {
      case 0:
        return 'Unable to connect to the server. Please check your internet connection.';
      case 400:
        return 'Invalid request. Please check your input and try again.';
      case 401:
        return 'Authentication required. Please refresh the page.';
      case 403:
        return 'You do not have permission to perform this action.';
      case 404:
        return 'The requested resource was not found.';
      case 408:
        return 'Request timed out. Please try again.';
      case 429:
        return 'Too many requests. Please wait a moment before trying again.';
      case 500:
        return 'Server error occurred. Please try again later.';
      case 503:
        return 'Service temporarily unavailable. Please try again later.';
      default:
        return error.message || 'A network error occurred. Please try again.';
    }
  }

  /**
   * Set loading state for an operation
   */
  setLoadingState(key: string, state: LoadingState): void {
    this.loadingStates.set(key, state);
    this.notifyLoadingStateChange(key, state);
  }

  /**
   * Update loading progress
   */
  updateLoadingProgress(key: string, progress: number): void {
    const currentState = this.loadingStates.get(key);
    if (currentState) {
      const updatedState = { ...currentState, progress };
      this.loadingStates.set(key, updatedState);
      this.notifyLoadingStateChange(key, updatedState);
    }
  }

  /**
   * Clear loading state
   */
  clearLoadingState(key: string): void {
    this.loadingStates.delete(key);
    this.notifyLoadingStateChange(key, { isLoading: false });
  }

  /**
   * Get current loading state
   */
  getLoadingState(key: string): LoadingState {
    return this.loadingStates.get(key) || { isLoading: false };
  }

  /**
   * Check if any operation is loading
   */
  isAnyLoading(): boolean {
    return Array.from(this.loadingStates.values()).some((state) => state.isLoading);
  }

  /**
   * Notify components of loading state changes
   */
  private notifyLoadingStateChange(key: string, state: LoadingState): void {
    const event = new CustomEvent('loadingStateChange', {
      detail: { key, state },
    });
    window.dispatchEvent(event);
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/**
 * Custom error classes
 */
export class NetworkError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: any
  ) {
    super(message);
    this.name = 'NetworkError';
  }
}

export class ValidationError extends Error {
  constructor(
    message: string,
    public details?: {
      field?: string;
      expected?: string;
      received?: string;
      suggestions?: string[];
    }
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class ApplicationError extends Error {
  constructor(
    message: string,
    public details?: any
  ) {
    super(message);
    this.name = 'ApplicationError';
  }
}

// Export singleton instance
export const errorHandler = ErrorHandler.getInstance();
