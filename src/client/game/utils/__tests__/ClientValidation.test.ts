/**
 * Tests for client-side validation utilities
 */

import { describe, it, expect } from 'vitest';
import { ClientValidation } from '../ClientValidation.js';
import { ValidationErrorCode } from '../../../../shared/types/validation.js';

describe('ClientValidation', () => {
  describe('validateMoveFormat', () => {
    it('should validate a complete and valid move', () => {
      const result = ClientValidation.validateMoveFormat(
        'The suspect must be the butler',
        'Because the butler had access to the kitchen and the poison was found in the tea service',
        'root'
      );

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.completeness).toBe(100);
    });

    it('should reject empty claim', () => {
      const result = ClientValidation.validateMoveFormat('', 'Some reason', 'root');

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: ValidationErrorCode.MISSING_CLAIM,
          severity: 'error',
        })
      );
    });

    it('should reject short claim', () => {
      const result = ClientValidation.validateMoveFormat(
        'Short',
        'Some longer reason here',
        'root'
      );

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: ValidationErrorCode.INVALID_MOVE_FORMAT,
          message: expect.stringContaining('too short'),
          severity: 'error',
        })
      );
    });

    it('should reject empty reason', () => {
      const result = ClientValidation.validateMoveFormat('Valid claim here', '', 'root');

      expect(result.isValid).toBe(false);
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          code: ValidationErrorCode.MISSING_REASON,
          severity: 'error',
        })
      );
    });

    it('should provide warnings for uncertain language', () => {
      const result = ClientValidation.validateMoveFormat(
        'Maybe the suspect is guilty',
        'Perhaps they had the opportunity to commit the crime',
        'root'
      );

      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.warnings).toContainEqual(
        expect.objectContaining({
          message: expect.stringContaining('uncertain language'),
          severity: 'warning',
        })
      );
    });

    it('should calculate completeness correctly', () => {
      // Empty form
      let result = ClientValidation.validateMoveFormat('', '', '');
      expect(result.completeness).toBe(0);

      // Only claim
      result = ClientValidation.validateMoveFormat('Valid claim here', '', 'root');
      expect(result.completeness).toBe(67); // 33% + 34% for respondsTo

      // Claim and reason
      result = ClientValidation.validateMoveFormat(
        'Valid claim here',
        'Valid reason with enough characters',
        'root'
      );
      expect(result.completeness).toBe(100);
    });
  });

  describe('validateField', () => {
    it('should validate claim field', () => {
      const errors = ClientValidation.validateField('claim', 'Valid claim');
      expect(errors).toHaveLength(0);
    });

    it('should validate reason field', () => {
      const errors = ClientValidation.validateField(
        'reason',
        'Valid reason with enough characters'
      );
      expect(errors).toHaveLength(0);
    });

    it('should validate respondsTo field', () => {
      const errors = ClientValidation.validateField('respondsTo', 'root');
      expect(errors).toHaveLength(0);
    });
  });

  describe('canSubmit', () => {
    it('should return true for valid complete form', () => {
      const canSubmit = ClientValidation.canSubmit(
        'Valid claim here',
        'Valid reason with enough characters to meet minimum',
        'root'
      );
      expect(canSubmit).toBe(true);
    });

    it('should return false for incomplete form', () => {
      const canSubmit = ClientValidation.canSubmit('', '', '');
      expect(canSubmit).toBe(false);
    });

    it('should return false for invalid form', () => {
      const canSubmit = ClientValidation.canSubmit(
        'Short', // Too short
        'Valid reason with enough characters to meet minimum',
        'root'
      );
      expect(canSubmit).toBe(false);
    });
  });

  describe('getCharacterStatus', () => {
    it('should return correct status for different lengths', () => {
      // Under minimum
      let status = ClientValidation.getCharacterStatus('Short', 10, 200);
      expect(status.status).toBe('under');
      expect(status.color).toBe('#666666');

      // Valid length
      status = ClientValidation.getCharacterStatus('Valid length text', 10, 200);
      expect(status.status).toBe('valid');
      expect(status.color).toBe('#28a745');

      // Warning (approaching limit)
      const longText = 'x'.repeat(185); // 185 chars, approaching 200 limit
      status = ClientValidation.getCharacterStatus(longText, 10, 200);
      expect(status.status).toBe('warning');
      expect(status.color).toBe('#ffc107');

      // Over limit
      const tooLongText = 'x'.repeat(250);
      status = ClientValidation.getCharacterStatus(tooLongText, 10, 200);
      expect(status.status).toBe('over');
      expect(status.color).toBe('#dc3545');
    });
  });

  describe('getValidationIcon', () => {
    it('should return correct icons for different states', () => {
      expect(ClientValidation.getValidationIcon(true, false)).toBe('✓');
      expect(ClientValidation.getValidationIcon(true, true)).toBe('⚠');
      expect(ClientValidation.getValidationIcon(false, false)).toBe('✗');
      expect(ClientValidation.getValidationIcon(false, true)).toBe('✗');
    });
  });

  describe('getValidationColor', () => {
    it('should return correct colors for different states', () => {
      expect(ClientValidation.getValidationColor(true, false)).toBe('#28a745');
      expect(ClientValidation.getValidationColor(true, true)).toBe('#ffc107');
      expect(ClientValidation.getValidationColor(false, false)).toBe('#dc3545');
      expect(ClientValidation.getValidationColor(false, true)).toBe('#dc3545');
    });
  });
});
