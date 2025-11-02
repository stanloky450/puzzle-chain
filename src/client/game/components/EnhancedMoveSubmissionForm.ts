import { MoveSubmissionForm, MoveSubmissionConfig } from './MoveSubmissionForm';
import { errorHandler, ValidationError, NetworkError } from '../utils/ErrorHandler';
import { ErrorDisplay } from './ErrorDisplay';
import { LoadingIndicator } from './LoadingIndicator';
import { apiService } from '../services/ApiService';
import { Move } from '../../../shared/types/models';
import { SubmitMoveRequest } from '../../../shared/types/api';

export interface EnhancedMoveSubmissionConfig extends MoveSubmissionConfig {
  showLoadingIndicator?: boolean;
  showErrorDisplay?: boolean;
  retryOnFailure?: boolean;
}

/**
 * Enhanced wrapper around MoveSubmissionForm with comprehensive error handling
 */
export class EnhancedMoveSubmissionForm {
  private baseForm: MoveSubmissionForm;
  private config: EnhancedMoveSubmissionConfig;
  private errorDisplay?: ErrorDisplay;
  private loadingIndicator?: LoadingIndicator;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, config: EnhancedMoveSubmissionConfig) {
    this.scene = scene;
    this.config = {
      showLoadingIndicator: true,
      showErrorDisplay: true,
      retryOnFailure: true,
      ...config,
    };

    // Create enhanced config with error handling callbacks
    const enhancedConfig: MoveSubmissionConfig = {
      ...config,
      onMoveSubmitted: this.handleMoveSubmitted.bind(this),
      onValidationError: this.handleValidationError.bind(this),
    };

    this.baseForm = new MoveSubmissionForm(scene, enhancedConfig);
    this.setupErrorHandling();
  }

  private setupErrorHandling(): void {
    if (this.config.showErrorDisplay) {
      // Create error display for the canvas container
      const canvasContainer = this.scene.game.canvas.parentElement || document.body;
      this.errorDisplay = new ErrorDisplay({
        container: canvasContainer,
        autoHide: true,
        autoHideDelay: 5000,
        showRetryButton: this.config.retryOnFailure,
      });
    }

    if (this.config.showLoadingIndicator) {
      // Create loading indicator for the canvas
      const canvasContainer = this.scene.game.canvas.parentElement || document.body;
      this.loadingIndicator = new LoadingIndicator({
        container: canvasContainer,
        showProgress: true,
        showOperation: true,
        className: 'move-submission-loading',
      });
    }
  }

  private async handleMoveSubmitted(move: Move): Promise<void> {
    try {
      // Show success message
      if (this.errorDisplay) {
        this.errorDisplay.showSuccess(
          `Move #${move.moveNumber} submitted successfully! It's now pending community votes.`,
          { title: 'Move Submitted' }
        );
      }

      // Call original callback if provided
      if (this.config.onMoveSubmitted) {
        await this.config.onMoveSubmitted(move);
      }

      // Refresh puzzle state to show the new move
      await this.refreshPuzzleState();
    } catch (error) {
      console.error('Error in move submission callback:', error);
      if (this.errorDisplay) {
        this.errorDisplay.showError(
          error instanceof Error ? error : 'Failed to process move submission'
        );
      }
    }
  }

  private handleValidationError(errors: string[]): void {
    if (this.errorDisplay && errors.length > 0) {
      const validationError = new ValidationError('Move validation failed', {
        suggestions: errors,
      });
      this.errorDisplay.showValidationError(validationError);
    }

    // Call original callback if provided
    if (this.config.onValidationError) {
      this.config.onValidationError(errors);
    }
  }

  /**
   * Enhanced move submission with comprehensive error handling
   */
  async submitMoveWithErrorHandling(
    claim: string,
    reason: string,
    respondsTo: string
  ): Promise<Move | null> {
    try {
      const submitRequest: SubmitMoveRequest = {
        puzzleId: this.config.puzzle.id,
        claim,
        reason,
        respondsTo,
      };

      const response = await apiService.submitMove(submitRequest);

      if (response.status === 'success' && response.data) {
        return response.data;
      } else {
        throw new Error(response.error?.message || 'Failed to submit move');
      }
    } catch (error) {
      console.error('Move submission error:', error);

      if (this.errorDisplay) {
        if (error instanceof ValidationError) {
          this.errorDisplay.showValidationError(error);
        } else if (error instanceof NetworkError) {
          this.errorDisplay.showNetworkError(
            error,
            this.config.retryOnFailure
              ? () => this.retryMoveSubmission(claim, reason, respondsTo)
              : undefined
          );
        } else {
          this.errorDisplay.showError(error instanceof Error ? error : 'Failed to submit move');
        }
      }

      return null;
    }
  }

  /**
   * Retry move submission
   */
  private async retryMoveSubmission(
    claim: string,
    reason: string,
    respondsTo: string
  ): Promise<void> {
    const result = await this.submitMoveWithErrorHandling(claim, reason, respondsTo);
    if (result) {
      await this.handleMoveSubmitted(result);
    }
  }

  /**
   * Enhanced move validation with error handling
   */
  async validateMoveWithErrorHandling(
    claim: string,
    reason: string,
    respondsTo: string
  ): Promise<{ isValid: boolean; errors: string[]; warnings: string[] }> {
    try {
      const response = await apiService.validateMove({
        puzzleId: this.config.puzzle.id,
        claim,
        reason,
        respondsTo,
        moveId: '', // Not needed for validation
      });

      if (response.status === 'success' && response.data) {
        return {
          isValid: response.data.isValid || false,
          errors: response.data.errors || [],
          warnings: response.data.warnings || [],
        };
      } else {
        throw new Error(response.error?.message || 'Validation failed');
      }
    } catch (error) {
      console.error('Move validation error:', error);

      if (this.errorDisplay) {
        if (error instanceof NetworkError && error.status >= 500) {
          this.errorDisplay.showError(
            'Validation service temporarily unavailable. Your move may still be valid.',
            { type: 'warning' }
          );
        } else {
          this.errorDisplay.showError(error instanceof Error ? error : 'Validation failed');
        }
      }

      return {
        isValid: false,
        errors: ['Unable to validate move. Please try again.'],
        warnings: [],
      };
    }
  }

  /**
   * Refresh puzzle state after move submission
   */
  private async refreshPuzzleState(): Promise<void> {
    try {
      const [puzzleState, moves] = await Promise.all([
        apiService.getPuzzleState(this.config.puzzle.id),
        apiService.getPuzzleMoves(this.config.puzzle.id),
      ]);

      // Update available moves for the form
      if (Array.isArray(moves)) {
        this.updateAvailableMoves(moves);
      }

      // Emit event for other components to refresh
      const refreshEvent = new CustomEvent('puzzleStateRefresh', {
        detail: { puzzleId: this.config.puzzle.id, state: puzzleState, moves },
      });
      window.dispatchEvent(refreshEvent);
    } catch (error) {
      console.error('Failed to refresh puzzle state:', error);
      // Don't show error for this background operation
    }
  }

  /**
   * Update available moves in the form
   */
  updateAvailableMoves(moves: Move[]): void {
    this.config.availableMoves = moves;
    // The base form would need to be updated to support this
    // For now, we'll just update the config
  }

  /**
   * Show loading state for specific operation
   */
  showLoading(operation: string): void {
    if (this.loadingIndicator) {
      this.loadingIndicator.showLoadingFor(operation);
    }
  }

  /**
   * Hide loading state
   */
  hideLoading(operation: string): void {
    if (this.loadingIndicator) {
      this.loadingIndicator.hideLoadingFor(operation);
    }
  }

  /**
   * Update loading progress
   */
  updateProgress(operation: string, progress: number): void {
    if (this.loadingIndicator) {
      this.loadingIndicator.updateProgress(operation, progress);
    }
  }

  /**
   * Show error message
   */
  showError(error: Error | string, options?: { retryAction?: () => void }): void {
    if (this.errorDisplay) {
      this.errorDisplay.showError(error, {
        retryAction: options?.retryAction,
        dismissible: true,
      });
    }
  }

  /**
   * Show success message
   */
  showSuccess(message: string): void {
    if (this.errorDisplay) {
      this.errorDisplay.showSuccess(message);
    }
  }

  /**
   * Get the underlying form instance
   */
  getBaseForm(): MoveSubmissionForm {
    return this.baseForm;
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    if (this.errorDisplay) {
      this.errorDisplay.destroy();
    }
    if (this.loadingIndicator) {
      this.loadingIndicator.destroy();
    }
    // Base form cleanup would be handled by Phaser scene destruction
  }
}

/**
 * Factory function to create enhanced move submission form
 */
export function createEnhancedMoveSubmissionForm(
  scene: Phaser.Scene,
  config: EnhancedMoveSubmissionConfig
): EnhancedMoveSubmissionForm {
  return new EnhancedMoveSubmissionForm(scene, config);
}
