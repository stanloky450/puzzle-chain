/**
 * Main export file for all shared types
 */

// Core Models
export * from './models.js';

// API Types
export * from './api.js';

// Validation Types
export * from './validation.js';

// Constants
export * from '../constants.js';

// Utility Types
export interface PaginationParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

// Common Response Helpers
export interface SuccessResponse<T = any> {
  status: 'success';
  data: T;
}

export interface ErrorResponseType {
  status: 'error';
  error: {
    code: string;
    message: string;
    details?: Record<string, any>;
  };
}