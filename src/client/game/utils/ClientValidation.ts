/**
 * Client-side validation utilities for immediate feedback
 * Provides real-time validation before server-side validation
 */

import { ValidationErrorCode } from '../../../shared/types/validation.js';

export interface ClientValidationError {
  code: ValidationErrorCode;
  message: string;
  field?: string;
  severity: 'error' | 'warning';
}

export interface ClientValidationResult {
  isValid: boolean;
  errors: ClientValidationError[];
  warnings: ClientValidationError[];
  suggestions: string[];
  completeness: number;
  nextStep: string;
}

export class ClientValidation {
  // Immediate format validation for real-time feedback
  static validateMoveFormat(
    claim: string,
    reason: string,
    respondsTo: string
  ): ClientValidationResult {
    const errors: ClientValidationError[] = [];
    const warnings: ClientValidationError[] = [];
    const suggestions: string[] = [];

    // Validate claim
    const claimErrors = this.validateClaim(claim);
    errors.push(...claimErrors.filter((e) => e.severity === 'error'));
    warnings.push(...claimErrors.filter((e) => e.severity === 'warning'));

    // Validate reason
    const reasonErrors = this.validateReason(reason);
    errors.push(...reasonErrors.filter((e) => e.severity === 'error'));
    warnings.push(...reasonErrors.filter((e) => e.severity === 'warning'));

    // Validate responds to
    const respondsToErrors = this.validateRespondsTo(respondsTo);
    errors.push(...respondsToErrors);

    // Generate suggestions based on content
    suggestions.push(...this.generateSuggestions(claim, reason));

    // Calculate completeness
    const completeness = this.calculateCompleteness(claim, reason, respondsTo);
    const nextStep = this.getNextStep(claim, reason, respondsTo, errors);

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      suggestions,
      completeness,
      nextStep,
    };
  }

  private static validateClaim(claim: string): ClientValidationError[] {
    const errors: ClientValidationError[] = [];

    if (!claim || claim.trim().length === 0) {
      errors.push({
        code: ValidationErrorCode.MISSING_CLAIM,
        message: 'Claim is required',
        field: 'claim',
        severity: 'error',
      });
      return errors;
    }

    // Length validation
    if (claim.length < 10) {
      errors.push({
        code: ValidationErrorCode.INVALID_MOVE_FORMAT,
        message: `Claim too short (${claim.length}/10 minimum)`,
        field: 'claim',
        severity: 'error',
      });
    }

    if (claim.length > 200) {
      errors.push({
        code: ValidationErrorCode.INVALID_MOVE_FORMAT,
        message: `Claim too long (${claim.length}/200 maximum)`,
        field: 'claim',
        severity: 'error',
      });
    }

    // Content quality warnings
    if (claim.length >= 10 && claim.length < 20) {
      errors.push({
        code: ValidationErrorCode.INVALID_MOVE_FORMAT,
        message: 'Consider providing a more detailed claim',
        field: 'claim',
        severity: 'warning',
      });
    }

    if (claim.trim().endsWith('?')) {
      errors.push({
        code: ValidationErrorCode.INVALID_MOVE_FORMAT,
        message: 'Claims should be statements, not questions',
        field: 'claim',
        severity: 'warning',
      });
    }

    // Check for uncertain language
    const uncertainWords = ['maybe', 'perhaps', 'might', 'could be', 'possibly'];
    if (uncertainWords.some((word) => claim.toLowerCase().includes(word))) {
      errors.push({
        code: ValidationErrorCode.INVALID_MOVE_FORMAT,
        message: 'Avoid uncertain language in claims',
        field: 'claim',
        severity: 'warning',
      });
    }

    return errors;
  }

  private static validateReason(reason: string): ClientValidationError[] {
    const errors: ClientValidationError[] = [];

    if (!reason || reason.trim().length === 0) {
      errors.push({
        code: ValidationErrorCode.MISSING_REASON,
        message: 'Reason is required',
        field: 'reason',
        severity: 'error',
      });
      return errors;
    }

    // Length validation
    if (reason.length < 20) {
      errors.push({
        code: ValidationErrorCode.INVALID_MOVE_FORMAT,
        message: `Reason too short (${reason.length}/20 minimum)`,
        field: 'reason',
        severity: 'error',
      });
    }

    if (reason.length > 500) {
      errors.push({
        code: ValidationErrorCode.INVALID_MOVE_FORMAT,
        message: `Reason too long (${reason.length}/500 maximum)`,
        field: 'reason',
        severity: 'error',
      });
    }

    // Content quality warnings
    if (reason.length >= 20 && reason.length < 50) {
      errors.push({
        code: ValidationErrorCode.INVALID_MOVE_FORMAT,
        message: 'Consider providing more detailed reasoning',
        field: 'reason',
        severity: 'warning',
      });
    }

    // Check for logical connectors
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
      errors.push({
        code: ValidationErrorCode.INVALID_MOVE_FORMAT,
        message: 'Consider using logical connectors in your reasoning',
        field: 'reason',
        severity: 'warning',
      });
    }

    return errors;
  }

  private static validateRespondsTo(respondsTo: string): ClientValidationError[] {
    const errors: ClientValidationError[] = [];

    if (!respondsTo || respondsTo.trim().length === 0) {
      errors.push({
        code: ValidationErrorCode.MISSING_RESPONDS_TO,
        message: 'Must specify which move this responds to',
        field: 'respondsTo',
        severity: 'error',
      });
    }

    return errors;
  }

  private static generateSuggestions(claim: string, reason: string): string[] {
    const suggestions: string[] = [];

    if (!claim || !reason) return suggestions;

    // Check for consistency between claim and reason
    const claimWords = claim
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word.length > 3);
    const reasonWords = reason
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word.length > 3);
    const commonWords = claimWords.filter((word) => reasonWords.includes(word));

    if (commonWords.length < 2) {
      suggestions.push('Ensure your claim and reason are closely related');
    }

    // Check for evidence references
    if (
      !reason.includes('evidence') &&
      !reason.includes('shows') &&
      !reason.includes('indicates') &&
      !reason.includes('proves')
    ) {
      suggestions.push('Consider referencing evidence to support your reasoning');
    }

    // Check for logical structure
    if (
      !reason.toLowerCase().includes(claim.toLowerCase().substring(0, Math.min(20, claim.length)))
    ) {
      suggestions.push('Explicitly connect your reasoning to your claim');
    }

    return suggestions;
  }

  private static calculateCompleteness(claim: string, reason: string, respondsTo: string): number {
    let completeness = 0;

    // Claim completion (33%)
    if (claim && claim.length >= 10 && claim.length <= 200) {
      completeness += 33;
    }

    // Reason completion (33%)
    if (reason && reason.length >= 20 && reason.length <= 500) {
      completeness += 33;
    }

    // Responds to completion (34%)
    if (respondsTo && respondsTo !== '') {
      completeness += 34;
    }

    return completeness;
  }

  private static getNextStep(
    claim: string,
    reason: string,
    respondsTo: string,
    errors: ClientValidationError[]
  ): string {
    // Return first error message if any
    if (errors.length > 0) {
      return errors[0]?.message || 'Validation error';
    }

    // Progressive guidance
    if (!claim) {
      return 'Enter your logical claim';
    }

    if (claim.length < 10) {
      return `Claim needs ${10 - claim.length} more characters`;
    }

    if (!reason) {
      return 'Explain your reasoning';
    }

    if (reason.length < 20) {
      return `Reason needs ${20 - reason.length} more characters`;
    }

    if (!respondsTo || respondsTo === '') {
      return 'Select which move this responds to';
    }

    return 'Ready to submit';
  }

  // Field-specific validation for immediate feedback
  static validateField(fieldName: string, value: string): ClientValidationError[] {
    switch (fieldName) {
      case 'claim':
        return this.validateClaim(value);
      case 'reason':
        return this.validateReason(value);
      case 'respondsTo':
        return this.validateRespondsTo(value);
      default:
        return [];
    }
  }

  // Check if form can be submitted
  static canSubmit(claim: string, reason: string, respondsTo: string): boolean {
    const result = this.validateMoveFormat(claim, reason, respondsTo);
    return result.isValid && result.completeness === 100;
  }

  // Get character count status
  static getCharacterStatus(
    text: string,
    minLength: number,
    maxLength: number
  ): {
    count: number;
    status: 'under' | 'valid' | 'warning' | 'over';
    color: string;
  } {
    const count = text.length;

    if (count > maxLength) {
      return { count, status: 'over', color: '#dc3545' };
    }

    if (count > maxLength * 0.9) {
      return { count, status: 'warning', color: '#ffc107' };
    }

    if (count >= minLength) {
      return { count, status: 'valid', color: '#28a745' };
    }

    return { count, status: 'under', color: '#666666' };
  }

  // Format validation messages for display
  static formatValidationMessage(error: ClientValidationError): string {
    let message = error.message;

    if (error.field) {
      message = `${error.field}: ${message}`;
    }

    return message;
  }

  // Get validation icon based on status
  static getValidationIcon(isValid: boolean, hasWarnings: boolean): string {
    if (isValid && !hasWarnings) return '✓';
    if (isValid && hasWarnings) return '⚠';
    return '✗';
  }

  // Get validation color based on status
  static getValidationColor(isValid: boolean, hasWarnings: boolean): string {
    if (isValid && !hasWarnings) return '#28a745';
    if (isValid && hasWarnings) return '#ffc107';
    return '#dc3545';
  }
}
