import * as Phaser from 'phaser';
import { ValidationErrorCode } from '../../../shared/types/validation.js';

export interface ValidationFeedbackConfig {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  suggestions: string[];
}

export interface ValidationError {
  code: ValidationErrorCode;
  message: string;
  field?: string;
  severity: 'error' | 'warning';
}

export interface ValidationWarning {
  message: string;
  suggestion?: string;
}

export class MoveValidationFeedback {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private config: ValidationFeedbackConfig;

  // UI Elements
  private background!: Phaser.GameObjects.Graphics;
  private titleText!: Phaser.GameObjects.Text;
  private statusIndicator!: Phaser.GameObjects.Graphics;
  private statusText!: Phaser.GameObjects.Text;
  private feedbackContainer!: Phaser.GameObjects.Container;
  private successContainer!: Phaser.GameObjects.Container;

  // State
  private currentValidationState: 'idle' | 'validating' | 'valid' | 'invalid' | 'error' = 'idle';
  private currentResult: ValidationResult | null = null;

  constructor(scene: Phaser.Scene, config: ValidationFeedbackConfig) {
    this.scene = scene;
    this.config = config;
    this.container = scene.add.container(config.x, config.y);

    this.createFeedbackSystem();
  }

  private createFeedbackSystem(): void {
    // Background
    this.background = this.scene.add.graphics();
    this.background.fillStyle(0xffffff);
    this.background.lineStyle(1, 0xe9ecef);
    this.background.fillRoundedRect(0, 0, this.config.width, this.config.height, 6);
    this.background.strokeRoundedRect(0, 0, this.config.width, this.config.height, 6);
    this.container.add(this.background);

    // Title
    this.titleText = this.scene.add.text(15, 15, 'Validation Status', {
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#333333',
    });
    this.container.add(this.titleText);

    // Status indicator
    this.statusIndicator = this.scene.add.graphics();
    this.container.add(this.statusIndicator);

    // Status text
    this.statusText = this.scene.add.text(35, 15, 'Ready to validate', {
      fontSize: '12px',
      color: '#666666',
    });
    this.container.add(this.statusText);

    // Feedback container for errors/warnings
    this.feedbackContainer = this.scene.add.container(15, 45);
    this.container.add(this.feedbackContainer);

    // Success container
    this.successContainer = this.scene.add.container(15, 45);
    this.container.add(this.successContainer);
    this.successContainer.setVisible(false);

    // Initialize with idle state
    this.updateStatusIndicator('idle');
  }

  private updateStatusIndicator(
    state: 'idle' | 'validating' | 'valid' | 'invalid' | 'error'
  ): void {
    this.currentValidationState = state;
    this.statusIndicator.clear();

    const x = 20;
    const y = 20;

    switch (state) {
      case 'idle':
        this.statusIndicator.fillStyle(0xcccccc);
        this.statusIndicator.fillCircle(x, y, 5);
        this.statusText.setText('Ready to validate');
        this.statusText.setColor('#666666');
        break;

      case 'validating':
        this.statusIndicator.fillStyle(0x17a2b8);
        this.statusIndicator.fillCircle(x, y, 5);
        this.statusText.setText('Validating move...');
        this.statusText.setColor('#17a2b8');

        // Add spinning animation
        this.scene.tweens.add({
          targets: this.statusIndicator,
          rotation: Math.PI * 2,
          duration: 1000,
          repeat: -1,
        });
        break;

      case 'valid':
        this.statusIndicator.fillStyle(0x28a745);
        this.statusIndicator.fillCircle(x, y, 5);

        // Add checkmark
        this.statusIndicator.lineStyle(2, 0xffffff);
        this.statusIndicator.beginPath();
        this.statusIndicator.moveTo(x - 2, y);
        this.statusIndicator.lineTo(x, y + 2);
        this.statusIndicator.lineTo(x + 3, y - 2);
        this.statusIndicator.strokePath();

        this.statusText.setText('Move is valid');
        this.statusText.setColor('#28a745');
        break;

      case 'invalid':
        this.statusIndicator.fillStyle(0xdc3545);
        this.statusIndicator.fillCircle(x, y, 5);

        // Add X mark
        this.statusIndicator.lineStyle(2, 0xffffff);
        this.statusIndicator.beginPath();
        this.statusIndicator.moveTo(x - 2, y - 2);
        this.statusIndicator.lineTo(x + 2, y + 2);
        this.statusIndicator.moveTo(x + 2, y - 2);
        this.statusIndicator.lineTo(x - 2, y + 2);
        this.statusIndicator.strokePath();

        this.statusText.setText('Move has errors');
        this.statusText.setColor('#dc3545');
        break;

      case 'error':
        this.statusIndicator.fillStyle(0x6c757d);
        this.statusIndicator.fillCircle(x, y, 5);

        // Add exclamation mark
        this.statusIndicator.lineStyle(2, 0xffffff);
        this.statusIndicator.beginPath();
        this.statusIndicator.moveTo(x, y - 2);
        this.statusIndicator.lineTo(x, y + 1);
        this.statusIndicator.moveTo(x, y + 2);
        this.statusIndicator.lineTo(x, y + 2);
        this.statusIndicator.strokePath();

        this.statusText.setText('Validation error');
        this.statusText.setColor('#6c757d');
        break;
    }
  }

  private renderFeedback(): void {
    // Clear existing feedback
    this.feedbackContainer.removeAll(true);
    this.successContainer.setVisible(false);

    if (!this.currentResult) return;

    if (this.currentResult.isValid) {
      this.renderSuccessFeedback();
    } else {
      this.renderErrorFeedback();
    }

    // Always show warnings if present
    if (this.currentResult.warnings.length > 0) {
      this.renderWarnings();
    }
  }

  private renderSuccessFeedback(): void {
    this.successContainer.removeAll(true);

    // Success background
    const successBg = this.scene.add.graphics();
    successBg.fillStyle(0xd4edda);
    successBg.lineStyle(1, 0xc3e6cb);
    successBg.fillRoundedRect(0, 0, this.config.width - 30, 40, 4);
    successBg.strokeRoundedRect(0, 0, this.config.width - 30, 40, 4);
    this.successContainer.add(successBg);

    // Success icon
    const successIcon = this.scene.add
      .text(10, 20, '✓', {
        fontSize: '16px',
        color: '#155724',
      })
      .setOrigin(0, 0.5);
    this.successContainer.add(successIcon);

    // Success message
    const successText = this.scene.add
      .text(30, 20, 'Move format and logic are valid', {
        fontSize: '12px',
        color: '#155724',
        fontStyle: 'bold',
      })
      .setOrigin(0, 0.5);
    this.successContainer.add(successText);

    // Show suggestions if any
    if (this.currentResult!.suggestions.length > 0) {
      const suggestionText = this.scene.add.text(
        30,
        35,
        `Suggestions: ${this.currentResult!.suggestions.join(', ')}`,
        {
          fontSize: '10px',
          color: '#0c5460',
          wordWrap: { width: this.config.width - 60 },
        }
      );
      this.successContainer.add(suggestionText);
    }

    this.successContainer.setVisible(true);
  }

  private renderErrorFeedback(): void {
    let yOffset = 0;

    // Group errors by severity
    const errors = this.currentResult!.errors.filter((e) => e.severity === 'error');
    const warnings = this.currentResult!.errors.filter((e) => e.severity === 'warning');

    // Render errors
    if (errors.length > 0) {
      yOffset += this.renderErrorGroup(errors, 'Errors', 0xf8d7da, 0xf5c6cb, '#721c24', yOffset);
    }

    // Render warnings
    if (warnings.length > 0) {
      yOffset += this.renderErrorGroup(
        warnings,
        'Warnings',
        0xfff3cd,
        0xffeaa7,
        '#856404',
        yOffset
      );
    }
  }

  private renderErrorGroup(
    errors: ValidationError[],
    title: string,
    bgColor: number,
    borderColor: number,
    textColor: string,
    yOffset: number
  ): number {
    const groupHeight = 30 + errors.length * 20;

    // Background
    const errorBg = this.scene.add.graphics();
    errorBg.fillStyle(bgColor);
    errorBg.lineStyle(1, borderColor);
    errorBg.fillRoundedRect(0, yOffset, this.config.width - 30, groupHeight, 4);
    errorBg.strokeRoundedRect(0, yOffset, this.config.width - 30, groupHeight, 4);
    this.feedbackContainer.add(errorBg);

    // Title
    const titleText = this.scene.add.text(10, yOffset + 10, title, {
      fontSize: '12px',
      fontStyle: 'bold',
      color: textColor,
    });
    this.feedbackContainer.add(titleText);

    // Error items
    errors.forEach((error, index) => {
      const errorY = yOffset + 25 + index * 20;

      // Error bullet
      const bullet = this.scene.add.text(15, errorY, '•', {
        fontSize: '12px',
        color: textColor,
      });
      this.feedbackContainer.add(bullet);

      // Error message
      const errorText = this.scene.add.text(25, errorY, this.formatErrorMessage(error), {
        fontSize: '11px',
        color: textColor,
        wordWrap: { width: this.config.width - 55 },
      });
      this.feedbackContainer.add(errorText);
    });

    return groupHeight + 10; // Add spacing
  }

  private renderWarnings(): void {
    const warningsY =
      this.feedbackContainer.list.length > 0 ? this.calculateFeedbackHeight() + 10 : 0;

    // Warning background
    const warningBg = this.scene.add.graphics();
    warningBg.fillStyle(0xd1ecf1);
    warningBg.lineStyle(1, 0xbee5eb);
    warningBg.fillRoundedRect(
      0,
      warningsY,
      this.config.width - 30,
      20 + this.currentResult!.warnings.length * 18,
      4
    );
    warningBg.strokeRoundedRect(
      0,
      warningsY,
      this.config.width - 30,
      20 + this.currentResult!.warnings.length * 18,
      4
    );
    this.feedbackContainer.add(warningBg);

    // Warning title
    const warningTitle = this.scene.add.text(10, warningsY + 10, 'Suggestions', {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#0c5460',
    });
    this.feedbackContainer.add(warningTitle);

    // Warning items
    this.currentResult!.warnings.forEach((warning, index) => {
      const warningY = warningsY + 25 + index * 18;

      const warningText = this.scene.add.text(15, warningY, `• ${warning.message}`, {
        fontSize: '10px',
        color: '#0c5460',
        wordWrap: { width: this.config.width - 45 },
      });
      this.feedbackContainer.add(warningText);
    });
  }

  private calculateFeedbackHeight(): number {
    let height = 0;
    this.feedbackContainer.list.forEach((item) => {
      if (item instanceof Phaser.GameObjects.Graphics) {
        // Approximate height based on graphics bounds
        height += 50; // Rough estimate
      }
    });
    return height;
  }

  private formatErrorMessage(error: ValidationError): string {
    let message = error.message;

    if (error.field) {
      message = `${error.field}: ${message}`;
    }

    // Add specific formatting based on error code
    switch (error.code) {
      case ValidationErrorCode.MISSING_CLAIM:
        message += ' (Required field)';
        break;
      case ValidationErrorCode.MISSING_REASON:
        message += ' (Required field)';
        break;
      case ValidationErrorCode.LOGICAL_CONTRADICTION:
        message += ' (Check your reasoning)';
        break;
      case ValidationErrorCode.CONSTRAINT_VIOLATION:
        message += ' (Violates puzzle constraints)';
        break;
      case ValidationErrorCode.INVALID_REFERENCE:
        message += ' (Referenced move not found)';
        break;
    }

    return message;
  }

  // Public methods
  public showValidating(): void {
    this.updateStatusIndicator('validating');
    this.currentResult = null;
    this.renderFeedback();
  }

  public showValidationResult(result: ValidationResult): void {
    this.currentResult = result;

    if (result.isValid) {
      this.updateStatusIndicator('valid');
    } else {
      this.updateStatusIndicator('invalid');
    }

    this.renderFeedback();
  }

  public showValidationError(errorMessage: string): void {
    this.updateStatusIndicator('error');
    this.currentResult = {
      isValid: false,
      errors: [
        {
          code: ValidationErrorCode.INVALID_MOVE_FORMAT,
          message: errorMessage,
          severity: 'error',
        },
      ],
      warnings: [],
      suggestions: [],
    };
    this.renderFeedback();
  }

  public showSuccess(message: string = 'Move submitted successfully!'): void {
    // Create temporary success overlay
    const successOverlay = this.scene.add.container(0, 0);
    this.container.add(successOverlay);

    // Success background
    const successBg = this.scene.add.graphics();
    successBg.fillStyle(0x28a745, 0.9);
    successBg.fillRoundedRect(0, 0, this.config.width, 60, 6);
    successOverlay.add(successBg);

    // Success icon
    const successIcon = this.scene.add
      .text(this.config.width / 2, 20, '🎉', {
        fontSize: '20px',
      })
      .setOrigin(0.5);
    successOverlay.add(successIcon);

    // Success message
    const successText = this.scene.add
      .text(this.config.width / 2, 40, message, {
        fontSize: '12px',
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    successOverlay.add(successText);

    // Animate in
    successOverlay.setAlpha(0);
    successOverlay.setScale(0.8);
    this.scene.tweens.add({
      targets: successOverlay,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: 300,
      ease: 'Back.easeOut',
    });

    // Auto-remove after delay
    this.scene.time.delayedCall(3000, () => {
      this.scene.tweens.add({
        targets: successOverlay,
        alpha: 0,
        scaleX: 0.8,
        scaleY: 0.8,
        duration: 200,
        ease: 'Power2.easeIn',
        onComplete: () => {
          successOverlay.destroy();
        },
      });
    });

    // Reset validation state
    this.reset();
  }

  public reset(): void {
    this.currentResult = null;
    this.updateStatusIndicator('idle');
    this.renderFeedback();
  }

  public getValidationState(): 'idle' | 'validating' | 'valid' | 'invalid' | 'error' {
    return this.currentValidationState;
  }

  public isValid(): boolean {
    return this.currentResult?.isValid || false;
  }

  public setVisible(visible: boolean): void {
    this.container.setVisible(visible);
  }

  public destroy(): void {
    this.container.destroy();
  }
}

// Client-side format validation utilities
export class ClientSideValidator {
  static validateMoveFormat(claim: string, reason: string, respondsTo: string): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    const suggestions: string[] = [];

    // Validate claim
    if (!claim || claim.trim().length === 0) {
      errors.push({
        code: ValidationErrorCode.MISSING_CLAIM,
        message: 'Claim is required',
        field: 'claim',
        severity: 'error',
      });
    } else {
      if (claim.length < 10) {
        errors.push({
          code: ValidationErrorCode.INVALID_MOVE_FORMAT,
          message: 'Claim must be at least 10 characters long',
          field: 'claim',
          severity: 'error',
        });
      }
      if (claim.length > 200) {
        errors.push({
          code: ValidationErrorCode.INVALID_MOVE_FORMAT,
          message: 'Claim must be less than 200 characters',
          field: 'claim',
          severity: 'error',
        });
      }
      if (claim.length < 20) {
        warnings.push({
          message: 'Consider providing a more detailed claim',
          suggestion: 'Add more context to make your claim clearer',
        });
      }

      // Enhanced claim validation
      if (claim.trim().endsWith('?')) {
        warnings.push({
          message: 'Claims should be statements, not questions',
          suggestion: 'Rephrase as a definitive statement',
        });
      }

      if (claim.includes('maybe') || claim.includes('perhaps') || claim.includes('might')) {
        warnings.push({
          message: 'Avoid uncertain language in claims',
          suggestion: 'Use more definitive language for stronger logical reasoning',
        });
      }
    }

    // Validate reason
    if (!reason || reason.trim().length === 0) {
      errors.push({
        code: ValidationErrorCode.MISSING_REASON,
        message: 'Reason is required',
        field: 'reason',
        severity: 'error',
      });
    } else {
      if (reason.length < 20) {
        errors.push({
          code: ValidationErrorCode.INVALID_MOVE_FORMAT,
          message: 'Reason must be at least 20 characters long',
          field: 'reason',
          severity: 'error',
        });
      }
      if (reason.length > 500) {
        errors.push({
          code: ValidationErrorCode.INVALID_MOVE_FORMAT,
          message: 'Reason must be less than 500 characters',
          field: 'reason',
          severity: 'error',
        });
      }
      if (reason.length < 50) {
        warnings.push({
          message: 'Consider providing more detailed reasoning',
          suggestion: 'Explain your logical steps more thoroughly',
        });
      }

      // Enhanced reason validation
      const logicalConnectors = [
        'because',
        'since',
        'therefore',
        'thus',
        'hence',
        'so',
        'as',
        'given that',
      ];
      const hasLogicalConnector = logicalConnectors.some((connector) =>
        reason.toLowerCase().includes(connector)
      );

      if (!hasLogicalConnector) {
        warnings.push({
          message: 'Consider using logical connectors in your reasoning',
          suggestion: 'Use words like "because", "since", "therefore" to strengthen logical flow',
        });
      }

      // Check for evidence or references
      if (
        !reason.includes('evidence') &&
        !reason.includes('shows') &&
        !reason.includes('indicates') &&
        !reason.includes('proves')
      ) {
        suggestions.push(
          'Consider referencing evidence or logical indicators to support your reasoning'
        );
      }
    }

    // Validate responds to
    if (!respondsTo || respondsTo.trim().length === 0) {
      errors.push({
        code: ValidationErrorCode.MISSING_RESPONDS_TO,
        message: 'Must specify which move this responds to',
        field: 'respondsTo',
        severity: 'error',
      });
    }

    // Add suggestions based on content analysis
    if (claim && reason) {
      // Check for consistency between claim and reason
      const claimWords = claim.toLowerCase().split(/\s+/);
      const reasonWords = reason.toLowerCase().split(/\s+/);
      const commonWords = claimWords.filter(
        (word) => reasonWords.includes(word) && word.length > 3
      );

      if (commonWords.length < 2) {
        warnings.push({
          message: 'Ensure your claim and reason are closely related',
          suggestion: 'Your reasoning should directly support your claim',
        });
      }

      // Check for logical structure
      if (!reason.toLowerCase().includes(claim.toLowerCase().substring(0, 20))) {
        suggestions.push('Consider explicitly connecting your reasoning to your claim');
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      suggestions,
    };
  }

  // Real-time validation for individual fields
  static validateField(fieldName: string, value: string, _context?: any): ValidationError[] {
    const errors: ValidationError[] = [];

    switch (fieldName) {
      case 'claim':
        if (!value.trim()) {
          errors.push({
            code: ValidationErrorCode.MISSING_CLAIM,
            message: 'Claim cannot be empty',
            field: 'claim',
            severity: 'error',
          });
        } else if (value.length < 10) {
          errors.push({
            code: ValidationErrorCode.INVALID_MOVE_FORMAT,
            message: `Claim too short (${value.length}/10 characters minimum)`,
            field: 'claim',
            severity: 'error',
          });
        } else if (value.length > 200) {
          errors.push({
            code: ValidationErrorCode.INVALID_MOVE_FORMAT,
            message: `Claim too long (${value.length}/200 characters maximum)`,
            field: 'claim',
            severity: 'error',
          });
        }
        break;

      case 'reason':
        if (!value.trim()) {
          errors.push({
            code: ValidationErrorCode.MISSING_REASON,
            message: 'Reason cannot be empty',
            field: 'reason',
            severity: 'error',
          });
        } else if (value.length < 20) {
          errors.push({
            code: ValidationErrorCode.INVALID_MOVE_FORMAT,
            message: `Reason too short (${value.length}/20 characters minimum)`,
            field: 'reason',
            severity: 'error',
          });
        } else if (value.length > 500) {
          errors.push({
            code: ValidationErrorCode.INVALID_MOVE_FORMAT,
            message: `Reason too long (${value.length}/500 characters maximum)`,
            field: 'reason',
            severity: 'error',
          });
        }
        break;

      case 'respondsTo':
        if (!value || value.trim() === '') {
          errors.push({
            code: ValidationErrorCode.MISSING_RESPONDS_TO,
            message: 'Must select which move this responds to',
            field: 'respondsTo',
            severity: 'error',
          });
        }
        break;
    }

    return errors;
  }

  // Progressive validation that provides immediate feedback
  static getProgressiveValidation(
    claim: string,
    reason: string,
    respondsTo: string
  ): {
    completeness: number;
    nextStep: string;
    canSubmit: boolean;
  } {
    let completeness = 0;
    let nextStep = '';
    let canSubmit = false;

    // Check claim completion (33%)
    if (claim && claim.length >= 10) {
      completeness += 33;
    } else if (!claim) {
      nextStep = 'Enter your logical claim';
    } else {
      nextStep = `Claim needs ${10 - claim.length} more characters`;
    }

    // Check reason completion (33%)
    if (reason && reason.length >= 20) {
      completeness += 33;
    } else if (!reason && completeness > 0) {
      nextStep = 'Explain your reasoning';
    } else if (reason && reason.length < 20) {
      nextStep = `Reason needs ${20 - reason.length} more characters`;
    }

    // Check responds to completion (34%)
    if (respondsTo && respondsTo !== '') {
      completeness += 34;
    } else if (completeness > 0 && !nextStep.includes('characters')) {
      nextStep = 'Select which move this responds to';
    }

    // Can submit if all basic requirements are met
    canSubmit = completeness === 100 && claim.length <= 200 && reason.length <= 500;

    return { completeness, nextStep, canSubmit };
  }

  static validateMoveLength(
    text: string,
    minLength: number,
    maxLength: number,
    fieldName: string
  ): ValidationError[] {
    const errors: ValidationError[] = [];

    if (text.length < minLength) {
      errors.push({
        code: ValidationErrorCode.INVALID_MOVE_FORMAT,
        message: `${fieldName} must be at least ${minLength} characters`,
        field: fieldName.toLowerCase(),
        severity: 'error',
      });
    }

    if (text.length > maxLength) {
      errors.push({
        code: ValidationErrorCode.INVALID_MOVE_FORMAT,
        message: `${fieldName} must be less than ${maxLength} characters`,
        field: fieldName.toLowerCase(),
        severity: 'error',
      });
    }

    return errors;
  }
}
