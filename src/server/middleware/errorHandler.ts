import { Request, Response, NextFunction } from 'express';
import { ErrorResponse, ApiResponse } from '../../shared/types/api.js';
import { ValidationErrorCode } from '../../shared/types/validation.js';

/**
 * Custom API Error class for structured error handling
 */
export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly errorCode: string;
  public readonly details?: Record<string, any> | undefined;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode: number = 500,
    errorCode: string = 'INTERNAL_ERROR',
    details?: Record<string, any>,
    isOperational: boolean = true
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
    this.isOperational = isOperational;

    // Ensure proper prototype chain for instanceof checks
    Object.setPrototypeOf(this, ApiError.prototype);
  }

  /**
   * Create a validation error
   */
  static validation(
    message: string,
    errorCode: ValidationErrorCode,
    details?: Record<string, any>
  ): ApiError {
    return new ApiError(message, 400, errorCode, details);
  }

  /**
   * Create a not found error
   */
  static notFound(resource: string, id?: string): ApiError {
    const message = id ? `${resource} with id '${id}' not found` : `${resource} not found`;
    return new ApiError(message, 404, 'NOT_FOUND', { resource, id });
  }

  /**
   * Create an unauthorized error
   */
  static unauthorized(action?: string): ApiError {
    const message = action ? `Unauthorized to perform action: ${action}` : 'Unauthorized';
    return new ApiError(message, 401, 'UNAUTHORIZED', { action });
  }

  /**
   * Create a forbidden error
   */
  static forbidden(reason?: string): ApiError {
    const message = reason ? `Forbidden: ${reason}` : 'Forbidden';
    return new ApiError(message, 403, 'FORBIDDEN', { reason });
  }

  /**
   * Create a rate limit error
   */
  static rateLimit(limit: number, windowMs: number): ApiError {
    return new ApiError(
      `Rate limit exceeded: ${limit} requests per ${windowMs}ms`,
      429,
      'RATE_LIMIT_EXCEEDED',
      { limit, windowMs }
    );
  }

  /**
   * Create a state corruption error
   */
  static stateCorruption(resource: string, details?: Record<string, any>): ApiError {
    return new ApiError(`State corruption detected in ${resource}`, 500, 'STATE_CORRUPTION', {
      resource,
      ...details,
    });
  }
}

/**
 * Error logging utility
 */
export class ErrorLogger {
  private static logLevel = process.env.LOG_LEVEL || 'info';

  static error(message: string, error?: Error | ApiError, context?: Record<string, any>): void {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level: 'error',
      message,
      error: error
        ? {
            name: error.name,
            message: error.message,
            stack: error.stack,
            ...(error instanceof ApiError
              ? {
                  statusCode: error.statusCode,
                  errorCode: error.errorCode,
                  details: error.details,
                  isOperational: error.isOperational,
                }
              : {}),
          }
        : undefined,
      context,
    };

    console.error(JSON.stringify(logEntry, null, 2));
  }

  static warn(message: string, context?: Record<string, any>): void {
    if (this.logLevel === 'debug' || this.logLevel === 'info' || this.logLevel === 'warn') {
      const timestamp = new Date().toISOString();
      const logEntry = {
        timestamp,
        level: 'warn',
        message,
        context,
      };
      console.warn(JSON.stringify(logEntry, null, 2));
    }
  }

  static info(message: string, context?: Record<string, any>): void {
    if (this.logLevel === 'debug' || this.logLevel === 'info') {
      const timestamp = new Date().toISOString();
      const logEntry = {
        timestamp,
        level: 'info',
        message,
        context,
      };
      console.info(JSON.stringify(logEntry, null, 2));
    }
  }

  static debug(message: string, context?: Record<string, any>): void {
    if (this.logLevel === 'debug') {
      const timestamp = new Date().toISOString();
      const logEntry = {
        timestamp,
        level: 'debug',
        message,
        context,
      };
      console.debug(JSON.stringify(logEntry, null, 2));
    }
  }
}

/**
 * Express error handling middleware
 */
export function errorHandler(
  error: Error | ApiError,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Log the error
  ErrorLogger.error('Request error occurred', error, {
    method: req.method,
    url: req.url,
    body: req.body,
    params: req.params,
    query: req.query,
  });

  // Handle ApiError instances
  if (error instanceof ApiError) {
    const errorResponse: ErrorResponse = {
      code: error.errorCode,
      message: error.message,
      ...(error.details && { details: error.details }),
    };

    const apiResponse: ApiResponse = {
      status: 'error',
      error: errorResponse,
    };

    res.status(error.statusCode).json(apiResponse);
    return;
  }

  // Handle validation errors from express-validator or similar
  if (error.name === 'ValidationError') {
    const errorResponse: ErrorResponse = {
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: { validationErrors: error.message },
    };

    const apiResponse: ApiResponse = {
      status: 'error',
      error: errorResponse,
    };

    res.status(400).json(apiResponse);
    return;
  }

  // Handle unexpected errors
  const errorResponse: ErrorResponse = {
    code: 'INTERNAL_ERROR',
    message: process.env.NODE_ENV === 'production' ? 'An unexpected error occurred' : error.message,
    ...(process.env.NODE_ENV !== 'production' &&
      error.stack && {
        details: { stack: error.stack },
      }),
  };

  const apiResponse: ApiResponse = {
    status: 'error',
    error: errorResponse,
  };

  res.status(500).json(apiResponse);
}

/**
 * Async error wrapper for route handlers
 */
export function asyncHandler<T extends Request, U extends Response>(
  fn: (req: T, res: U, next: NextFunction) => Promise<any>
) {
  return (req: T, res: U, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
