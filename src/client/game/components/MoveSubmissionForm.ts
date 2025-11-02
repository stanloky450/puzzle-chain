import * as Phaser from 'phaser';
import { Move, Puzzle } from '../../../shared/types/models.js';
import { SubmitMoveRequest, ValidateMoveRequest, ApiResponse } from '../../../shared/types/api.js';

export interface MoveSubmissionConfig {
  x: number;
  y: number;
  width: number;
  height: number;
  puzzle: Puzzle;
  availableMoves: Move[];
  onMoveSubmitted?: (move: Move) => void;
  onValidationError?: (errors: string[]) => void;
}

export class MoveSubmissionForm {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private config: MoveSubmissionConfig;

  // Form elements
  private background!: Phaser.GameObjects.Graphics;
  private titleText!: Phaser.GameObjects.Text;
  private claimInput!: HTMLInputElement;
  private reasonInput!: HTMLTextAreaElement;
  private respondsToDropdown!: HTMLSelectElement;
  private submitButton!: HTMLButtonElement;
  private previewContainer!: Phaser.GameObjects.Container;
  private previewText!: Phaser.GameObjects.Text;
  private errorContainer!: Phaser.GameObjects.Container;
  private errorText!: Phaser.GameObjects.Text;
  private validationIndicator!: Phaser.GameObjects.Graphics;

  // Form state
  private currentClaim: string = '';
  private currentReason: string = '';
  private currentRespondsTo: string = 'root';
  private lastValidationResult: { isValid: boolean; errors: string[] } | null = null;
  private validationTimeout: NodeJS.Timeout | null = null;

  // Additional UI elements for enhanced validation
  private progressContainer!: Phaser.GameObjects.Container;
  private progressBar!: Phaser.GameObjects.Graphics;
  private progressText!: Phaser.GameObjects.Text;
  private fieldErrors: { [key: string]: Phaser.GameObjects.Container } = {};
  private successMessage!: Phaser.GameObjects.Container;
  private characterCounters: { [key: string]: Phaser.GameObjects.Text } = {};

  constructor(scene: Phaser.Scene, config: MoveSubmissionConfig) {
    this.scene = scene;
    this.config = config;
    this.container = scene.add.container(config.x, config.y);

    this.createFormElements();
    this.setupEventListeners();
  }

  private createFormElements(): void {
    // Background
    this.background = this.scene.add.graphics();
    this.background.fillStyle(0xffffff);
    this.background.lineStyle(2, 0xcccccc);
    this.background.fillRoundedRect(0, 0, this.config.width, this.config.height, 8);
    this.background.strokeRoundedRect(0, 0, this.config.width, this.config.height, 8);
    this.container.add(this.background);

    // Title
    this.titleText = this.scene.add
      .text(this.config.width / 2, 20, 'Submit New Move', {
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#333333',
      })
      .setOrigin(0.5, 0);
    this.container.add(this.titleText);

    // Create HTML form elements
    this.createHtmlInputs();

    // Preview container
    this.previewContainer = this.scene.add.container(20, this.config.height - 180);
    this.container.add(this.previewContainer);

    const previewBg = this.scene.add.graphics();
    previewBg.fillStyle(0xf8f9fa);
    previewBg.lineStyle(1, 0xe9ecef);
    previewBg.fillRoundedRect(0, 0, this.config.width - 40, 80, 4);
    previewBg.strokeRoundedRect(0, 0, this.config.width - 40, 80, 4);
    this.previewContainer.add(previewBg);

    const previewLabel = this.scene.add.text(10, 5, 'Move Preview:', {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#666666',
    });
    this.previewContainer.add(previewLabel);

    this.previewText = this.scene.add.text(10, 25, 'Enter move details to see preview...', {
      fontSize: '11px',
      color: '#333333',
      wordWrap: { width: this.config.width - 60 },
    });
    this.previewContainer.add(this.previewText);

    // Error container
    this.errorContainer = this.scene.add.container(20, this.config.height - 90);
    this.container.add(this.errorContainer);

    const errorBg = this.scene.add.graphics();
    errorBg.fillStyle(0xfff3cd);
    errorBg.lineStyle(1, 0xffeaa7);
    errorBg.fillRoundedRect(0, 0, this.config.width - 40, 60, 4);
    errorBg.strokeRoundedRect(0, 0, this.config.width - 40, 60, 4);
    this.errorContainer.add(errorBg);

    this.errorText = this.scene.add.text(10, 10, '', {
      fontSize: '11px',
      color: '#856404',
      wordWrap: { width: this.config.width - 60 },
    });
    this.errorContainer.add(this.errorText);

    this.errorContainer.setVisible(false);

    // Validation indicator
    this.validationIndicator = this.scene.add.graphics();
    this.container.add(this.validationIndicator);
    this.updateValidationIndicator('idle');
  }

  private createHtmlInputs(): void {
    const canvas = this.scene.game.canvas;
    const canvasRect = canvas.getBoundingClientRect();
    const camera = this.scene.cameras.main;

    // Calculate absolute positions
    const baseX = canvasRect.left + (this.config.x + 20) * camera.zoom;
    const baseY = canvasRect.top + (this.config.y + 60) * camera.zoom;

    // Claim input
    this.claimInput = document.createElement('input');
    this.claimInput.type = 'text';
    this.claimInput.placeholder = 'Enter your logical claim...';
    this.claimInput.style.position = 'absolute';
    this.claimInput.style.left = `${baseX}px`;
    this.claimInput.style.top = `${baseY}px`;
    this.claimInput.style.width = `${(this.config.width - 40) * camera.zoom}px`;
    this.claimInput.style.height = `${30 * camera.zoom}px`;
    this.claimInput.style.fontSize = `${12 * camera.zoom}px`;
    this.claimInput.style.padding = `${5 * camera.zoom}px`;
    this.claimInput.style.border = '1px solid #ccc';
    this.claimInput.style.borderRadius = '4px';
    this.claimInput.style.zIndex = '1000';
    document.body.appendChild(this.claimInput);

    // Reason textarea
    this.reasonInput = document.createElement('textarea');
    this.reasonInput.placeholder = 'Explain your reasoning and justification...';
    this.reasonInput.style.position = 'absolute';
    this.reasonInput.style.left = `${baseX}px`;
    this.reasonInput.style.top = `${baseY + 50 * camera.zoom}px`;
    this.reasonInput.style.width = `${(this.config.width - 40) * camera.zoom}px`;
    this.reasonInput.style.height = `${80 * camera.zoom}px`;
    this.reasonInput.style.fontSize = `${12 * camera.zoom}px`;
    this.reasonInput.style.padding = `${5 * camera.zoom}px`;
    this.reasonInput.style.border = '1px solid #ccc';
    this.reasonInput.style.borderRadius = '4px';
    this.reasonInput.style.resize = 'vertical';
    this.reasonInput.style.zIndex = '1000';
    document.body.appendChild(this.reasonInput);

    // Responds to dropdown
    this.respondsToDropdown = document.createElement('select');
    this.respondsToDropdown.style.position = 'absolute';
    this.respondsToDropdown.style.left = `${baseX}px`;
    this.respondsToDropdown.style.top = `${baseY + 150 * camera.zoom}px`;
    this.respondsToDropdown.style.width = `${(this.config.width - 40) * camera.zoom}px`;
    this.respondsToDropdown.style.height = `${30 * camera.zoom}px`;
    this.respondsToDropdown.style.fontSize = `${12 * camera.zoom}px`;
    this.respondsToDropdown.style.padding = `${5 * camera.zoom}px`;
    this.respondsToDropdown.style.border = '1px solid #ccc';
    this.respondsToDropdown.style.borderRadius = '4px';
    this.respondsToDropdown.style.zIndex = '1000';
    document.body.appendChild(this.respondsToDropdown);

    // Submit button
    this.submitButton = document.createElement('button');
    this.submitButton.textContent = 'Submit Move';
    this.submitButton.style.position = 'absolute';
    this.submitButton.style.left = `${baseX + (this.config.width - 140) * camera.zoom}px`;
    this.submitButton.style.top = `${baseY + 190 * camera.zoom}px`;
    this.submitButton.style.width = `${120 * camera.zoom}px`;
    this.submitButton.style.height = `${35 * camera.zoom}px`;
    this.submitButton.style.fontSize = `${12 * camera.zoom}px`;
    this.submitButton.style.backgroundColor = '#007bff';
    this.submitButton.style.color = 'white';
    this.submitButton.style.border = 'none';
    this.submitButton.style.borderRadius = '4px';
    this.submitButton.style.cursor = 'pointer';
    this.submitButton.style.zIndex = '1000';
    this.submitButton.disabled = true;
    document.body.appendChild(this.submitButton);

    // Add labels
    this.addInputLabels();

    // Populate responds to dropdown
    this.populateRespondsToDropdown();
  }

  private addInputLabels(): void {
    const claimLabel = this.scene.add.text(20, 50, 'Claim:', {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#333333',
    });
    this.container.add(claimLabel);

    const reasonLabel = this.scene.add.text(20, 100, 'Reason:', {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#333333',
    });
    this.container.add(reasonLabel);

    const respondsToLabel = this.scene.add.text(20, 200, 'Responds to:', {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#333333',
    });
    this.container.add(respondsToLabel);

    // Add character counters
    this.characterCounters.claim = this.scene.add
      .text(this.config.width - 20, 50, '0/200', {
        fontSize: '10px',
        color: '#666666',
      })
      .setOrigin(1, 0);
    this.container.add(this.characterCounters.claim);

    this.characterCounters.reason = this.scene.add
      .text(this.config.width - 20, 100, '0/500', {
        fontSize: '10px',
        color: '#666666',
      })
      .setOrigin(1, 0);
    this.container.add(this.characterCounters.reason);
  }

  private populateRespondsToDropdown(): void {
    // Clear existing options
    this.respondsToDropdown.innerHTML = '';

    // Add root option
    const rootOption = document.createElement('option');
    rootOption.value = 'root';
    rootOption.textContent = 'Initial puzzle (start new reasoning chain)';
    this.respondsToDropdown.appendChild(rootOption);

    // Add options for each available move
    this.config.availableMoves
      .filter((move) => move.status === 'accepted')
      .forEach((move) => {
        const option = document.createElement('option');
        option.value = move.id;
        option.textContent = `Move #${move.moveNumber}: ${move.claim.substring(0, 50)}${move.claim.length > 50 ? '...' : ''}`;
        this.respondsToDropdown.appendChild(option);
      });
  }

  private setupEventListeners(): void {
    // Input change listeners for real-time validation
    this.claimInput.addEventListener('input', () => {
      this.currentClaim = this.claimInput.value;
      this.updatePreview();
      this.updateFormValidationState();
      this.scheduleValidation();
    });

    this.reasonInput.addEventListener('input', () => {
      this.currentReason = this.reasonInput.value;
      this.updatePreview();
      this.updateFormValidationState();
      this.scheduleValidation();
    });

    this.respondsToDropdown.addEventListener('change', () => {
      this.currentRespondsTo = this.respondsToDropdown.value;
      this.updatePreview();
      this.updateFormValidationState();
      this.scheduleValidation();
    });

    // Add character count feedback
    this.claimInput.addEventListener('input', () => {
      this.updateCharacterCount('claim', this.currentClaim.length, 200);
    });

    this.reasonInput.addEventListener('input', () => {
      this.updateCharacterCount('reason', this.currentReason.length, 500);
    });

    // Submit button
    this.submitButton.addEventListener('click', () => {
      this.handleSubmit();
    });

    // Form validation on focus/blur
    this.claimInput.addEventListener('blur', () => {
      this.validateField('claim');
    });

    this.reasonInput.addEventListener('blur', () => {
      this.validateField('reason');
    });
  }

  private updatePreview(): void {
    if (!this.currentClaim && !this.currentReason) {
      this.previewText.setText('Enter move details to see preview...');
      return;
    }

    const moveNumber = this.getNextMoveNumber();
    const respondsToText =
      this.currentRespondsTo === 'root' ? 'root' : this.getMoveDisplayText(this.currentRespondsTo);

    const preview = `Move ${moveNumber} — ${this.currentClaim || '[Claim]'} — Reason: ${this.currentReason || '[Reason]'} — Responds to: ${respondsToText}`;

    this.previewText.setText(preview);
  }

  private getNextMoveNumber(): number {
    const maxMoveNumber = Math.max(0, ...this.config.availableMoves.map((m) => m.moveNumber));
    return maxMoveNumber + 1;
  }

  private getMoveDisplayText(moveId: string): string {
    const move = this.config.availableMoves.find((m) => m.id === moveId);
    return move ? `Move ${move.moveNumber}` : 'Unknown move';
  }

  private scheduleValidation(): void {
    // Clear existing timeout
    if (this.validationTimeout) {
      clearTimeout(this.validationTimeout);
    }

    // Schedule new validation
    this.validationTimeout = setTimeout(() => {
      this.performRealTimeValidation();
    }, 500); // 500ms debounce
  }

  private async performRealTimeValidation(): Promise<void> {
    if (!this.currentClaim || !this.currentReason) {
      this.updateValidationIndicator('incomplete');
      this.submitButton.disabled = true;
      return;
    }

    // this.isValidating = true;
    this.updateValidationIndicator('validating');

    try {
      const validationRequest: ValidateMoveRequest = {
        puzzleId: this.config.puzzle.id,
        claim: this.currentClaim,
        reason: this.currentReason,
        respondsTo: this.currentRespondsTo,
      };

      const response = await fetch('/api/move/validate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(validationRequest),
      });

      const result: ApiResponse<{ isValid: boolean; errors?: string[]; warnings?: string[] }> =
        await response.json();

      if (result.status === 'success' && result.data) {
        this.lastValidationResult = {
          isValid: result.data.isValid,
          errors: result.data.errors || [],
        };

        if (result.data.isValid) {
          this.updateValidationIndicator('valid');
          this.hideErrors();
          this.submitButton.disabled = false;
          this.showValidationSuccess();
        } else {
          this.updateValidationIndicator('invalid');
          this.showErrors(result.data.errors || []);
          this.submitButton.disabled = true;
        }

        // Show warnings if any
        if (result.data.warnings && result.data.warnings.length > 0) {
          this.showWarnings(result.data.warnings);
        }
      } else {
        throw new Error(result.error?.message || 'Validation failed');
      }
    } catch (error) {
      console.error('Validation error:', error);
      this.updateValidationIndicator('error');
      this.showErrors(['Unable to validate move. Please try again.']);
      this.submitButton.disabled = true;
    } finally {
      // this.isValidating = false;
    }
  }

  private validateField(field: 'claim' | 'reason'): void {
    const { ClientValidation } = require('../utils/ClientValidation.js');

    const fieldValue = field === 'claim' ? this.currentClaim : this.currentReason;
    const errors = ClientValidation.validateField(field, fieldValue);

    if (errors.length > 0) {
      const errorMessages = errors
        .filter((e: any) => e.severity === 'error')
        .map((e: any) => e.message);
      if (errorMessages.length > 0) {
        this.showFieldErrors(field, errorMessages);
        this.updateFieldValidationIndicator(field, 'invalid');
      } else {
        this.hideFieldErrors(field);
        this.updateFieldValidationIndicator(field, 'valid');
      }
    } else {
      this.hideFieldErrors(field);
      this.updateFieldValidationIndicator(field, 'valid');
    }

    // Update overall form state
    this.updateFormValidationState();
  }

  private updateFormValidationState(): void {
    const { ClientValidation } = require('../utils/ClientValidation.js');

    const result = ClientValidation.validateMoveFormat(
      this.currentClaim,
      this.currentReason,
      this.currentRespondsTo
    );

    // Update progress indicator
    this.updateProgressIndicator(result.completeness, result.nextStep);

    // Enable/disable submit button based on validation
    const canSubmit = ClientValidation.canSubmit(
      this.currentClaim,
      this.currentReason,
      this.currentRespondsTo
    );
    this.submitButton.disabled = !canSubmit;

    // Update submit button text based on state
    if (!canSubmit) {
      this.submitButton.textContent = result.nextStep || 'Complete form to submit';
    } else {
      this.submitButton.textContent = 'Submit Move';
    }

    // Show warnings if any
    if (result.warnings.length > 0) {
      this.showValidationWarnings(result.warnings.map((w: any) => w.message));
    }
  }

  private updateProgressIndicator(completeness: number, nextStep: string): void {
    // Create or update progress bar
    if (!this.progressContainer) {
      this.progressContainer = this.scene.add.container(20, 35);
      this.container.add(this.progressContainer);

      // Progress background
      const progressBg = this.scene.add.graphics();
      progressBg.fillStyle(0xf8f9fa);
      progressBg.lineStyle(1, 0xe9ecef);
      progressBg.fillRoundedRect(0, 0, this.config.width - 40, 20, 10);
      progressBg.strokeRoundedRect(0, 0, this.config.width - 40, 20, 10);
      this.progressContainer.add(progressBg);

      // Progress bar
      this.progressBar = this.scene.add.graphics();
      this.progressContainer.add(this.progressBar);

      // Progress text
      this.progressText = this.scene.add
        .text((this.config.width - 40) / 2, 10, '', {
          fontSize: '10px',
          color: '#666666',
        })
        .setOrigin(0.5);
      this.progressContainer.add(this.progressText);
    }

    // Update progress bar
    this.progressBar.clear();
    if (completeness > 0) {
      const progressWidth = ((this.config.width - 40) * completeness) / 100;
      const color = completeness === 100 ? 0x28a745 : completeness > 66 ? 0x17a2b8 : 0xffc107;
      this.progressBar.fillStyle(color);
      this.progressBar.fillRoundedRect(0, 0, progressWidth, 20, 10);
    }

    // Update progress text
    this.progressText.setText(nextStep || `${completeness}% complete`);
  }

  private updateFieldValidationIndicator(
    field: 'claim' | 'reason',
    state: 'valid' | 'invalid'
  ): void {
    const inputElement = field === 'claim' ? this.claimInput : this.reasonInput;

    if (state === 'valid') {
      inputElement.style.borderColor = '#28a745';
      inputElement.style.backgroundColor = '#f8fff9';
    } else {
      inputElement.style.borderColor = '#dc3545';
      inputElement.style.backgroundColor = '#fff8f8';
    }
  }

  private showFieldErrors(field: 'claim' | 'reason', errors: string[]): void {
    // Create field-specific error display
    const fieldErrorKey = `${field}Errors`;

    if (!this.fieldErrors) {
      this.fieldErrors = {};
    }

    // Remove existing field errors
    if (this.fieldErrors[fieldErrorKey]) {
      this.fieldErrors[fieldErrorKey]?.destroy();
    }

    // Create new error display
    const yPosition = field === 'claim' ? 90 : 180;
    const errorContainer = this.scene.add.container(20, yPosition);
    this.container.add(errorContainer);

    const errorBg = this.scene.add.graphics();
    errorBg.fillStyle(0xfff3cd);
    errorBg.lineStyle(1, 0xffeaa7);
    errorBg.fillRoundedRect(0, 0, this.config.width - 40, 25, 4);
    errorBg.strokeRoundedRect(0, 0, this.config.width - 40, 25, 4);
    errorContainer.add(errorBg);

    const errorText = this.scene.add
      .text(8, 12, errors.join(', '), {
        fontSize: '10px',
        color: '#856404',
        wordWrap: { width: this.config.width - 56 },
      })
      .setOrigin(0, 0.5);
    errorContainer.add(errorText);

    this.fieldErrors[fieldErrorKey] = errorContainer;
  }

  private hideFieldErrors(field: 'claim' | 'reason'): void {
    if (!this.fieldErrors) return;

    const fieldErrorKey = `${field}Errors`;
    if (this.fieldErrors[fieldErrorKey]) {
      this.fieldErrors[fieldErrorKey]?.destroy();
      delete this.fieldErrors[fieldErrorKey];
    }
  }

  private showValidationWarnings(warnings: string[]): void {
    if (warnings.length === 0) return;

    // Remove existing warnings
    if (this.fieldErrors['warnings']) {
      this.fieldErrors['warnings'].destroy();
    }

    // Create warning display
    const warningContainer = this.scene.add.container(20, this.config.height - 120);
    this.container.add(warningContainer);

    const warningBg = this.scene.add.graphics();
    warningBg.fillStyle(0xd1ecf1);
    warningBg.lineStyle(1, 0xbee5eb);
    warningBg.fillRoundedRect(0, 0, this.config.width - 40, 35, 4);
    warningBg.strokeRoundedRect(0, 0, this.config.width - 40, 35, 4);
    warningContainer.add(warningBg);

    const warningIcon = this.scene.add
      .text(8, 17, '⚠', {
        fontSize: '14px',
        color: '#0c5460',
      })
      .setOrigin(0, 0.5);
    warningContainer.add(warningIcon);

    const warningText = this.scene.add
      .text(25, 17, warnings.join(', '), {
        fontSize: '10px',
        color: '#0c5460',
        wordWrap: { width: this.config.width - 65 },
      })
      .setOrigin(0, 0.5);
    warningContainer.add(warningText);

    this.fieldErrors['warnings'] = warningContainer;

    // Auto-hide warnings after 5 seconds
    this.scene.time.delayedCall(5000, () => {
      if (this.fieldErrors['warnings']) {
        this.scene.tweens.add({
          targets: this.fieldErrors['warnings'],
          alpha: 0,
          duration: 300,
          onComplete: () => {
            if (this.fieldErrors['warnings']) {
              this.fieldErrors['warnings'].destroy();
              delete this.fieldErrors['warnings'];
            }
          },
        });
      }
    });
  }

  private updateValidationIndicator(
    state: 'idle' | 'incomplete' | 'validating' | 'valid' | 'invalid' | 'error'
  ): void {
    this.validationIndicator.clear();

    const x = this.config.width - 30;
    const y = 20;

    switch (state) {
      case 'idle':
        this.validationIndicator.fillStyle(0xcccccc);
        this.validationIndicator.fillCircle(x, y, 6);
        break;
      case 'incomplete':
        this.validationIndicator.fillStyle(0xffc107);
        this.validationIndicator.fillCircle(x, y, 6);
        break;
      case 'validating':
        this.validationIndicator.fillStyle(0x17a2b8);
        this.validationIndicator.fillCircle(x, y, 6);
        // Add spinning animation
        this.scene.tweens.add({
          targets: this.validationIndicator,
          rotation: Math.PI * 2,
          duration: 1000,
          repeat: -1,
        });
        break;
      case 'valid':
        this.validationIndicator.fillStyle(0x28a745);
        this.validationIndicator.fillCircle(x, y, 6);
        // Add checkmark
        this.validationIndicator.lineStyle(2, 0xffffff);
        this.validationIndicator.beginPath();
        this.validationIndicator.moveTo(x - 3, y);
        this.validationIndicator.lineTo(x - 1, y + 2);
        this.validationIndicator.lineTo(x + 3, y - 2);
        this.validationIndicator.strokePath();
        break;
      case 'invalid':
        this.validationIndicator.fillStyle(0xdc3545);
        this.validationIndicator.fillCircle(x, y, 6);
        // Add X mark
        this.validationIndicator.lineStyle(2, 0xffffff);
        this.validationIndicator.beginPath();
        this.validationIndicator.moveTo(x - 3, y - 3);
        this.validationIndicator.lineTo(x + 3, y + 3);
        this.validationIndicator.moveTo(x + 3, y - 3);
        this.validationIndicator.lineTo(x - 3, y + 3);
        this.validationIndicator.strokePath();
        break;
      case 'error':
        this.validationIndicator.fillStyle(0x6c757d);
        this.validationIndicator.fillCircle(x, y, 6);
        // Add question mark
        this.validationIndicator.lineStyle(2, 0xffffff);
        this.validationIndicator.beginPath();
        this.validationIndicator.moveTo(x - 2, y - 2);
        this.validationIndicator.lineTo(x, y - 2);
        this.validationIndicator.lineTo(x, y);
        this.validationIndicator.moveTo(x, y + 2);
        this.validationIndicator.lineTo(x, y + 2);
        this.validationIndicator.strokePath();
        break;
    }
  }

  private showErrors(errors: string[]): void {
    this.errorText.setText(errors.join('\n'));
    this.errorContainer.setVisible(true);

    if (this.config.onValidationError) {
      this.config.onValidationError(errors);
    }
  }

  private showWarnings(warnings: string[]): void {
    // For now, just log warnings. Could be enhanced to show in UI
    console.warn('Move validation warnings:', warnings);
  }

  private hideErrors(): void {
    this.errorContainer.setVisible(false);
  }

  private async handleSubmit(): Promise<void> {
    if (!this.lastValidationResult?.isValid) {
      this.showErrors(['Please fix validation errors before submitting']);
      return;
    }

    this.submitButton.disabled = true;
    this.submitButton.textContent = 'Submitting...';

    try {
      const submitRequest: SubmitMoveRequest = {
        puzzleId: this.config.puzzle.id,
        claim: this.currentClaim,
        reason: this.currentReason,
        respondsTo: this.currentRespondsTo,
      };

      const response = await fetch('/api/move/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(submitRequest),
      });

      const result: ApiResponse<Move> = await response.json();

      if (result.status === 'success' && result.data) {
        // Success - notify parent and reset form
        if (this.config.onMoveSubmitted) {
          this.config.onMoveSubmitted(result.data);
        }

        this.resetForm();
        this.showSuccessMessage('Move submitted successfully!');
      } else {
        throw new Error(result.error?.message || 'Failed to submit move');
      }
    } catch (error) {
      console.error('Submit error:', error);
      this.showErrors([
        `Failed to submit move: ${error instanceof Error ? error.message : 'Unknown error'}`,
      ]);
    } finally {
      this.submitButton.disabled = false;
      this.submitButton.textContent = 'Submit Move';
    }
  }

  private resetForm(): void {
    this.claimInput.value = '';
    this.reasonInput.value = '';
    this.respondsToDropdown.value = 'root';

    this.currentClaim = '';
    this.currentReason = '';
    this.currentRespondsTo = 'root';

    this.updatePreview();
    this.updateValidationIndicator('idle');
    this.hideErrors();
    this.submitButton.disabled = true;
  }

  private showSuccessMessage(message: string): void {
    // Remove any existing success message
    if (this.successMessage) {
      this.successMessage.destroy();
    }

    // Create enhanced success message with animation
    this.successMessage = this.scene.add.container(0, 0);
    this.container.add(this.successMessage);

    // Success overlay background
    const overlay = this.scene.add.graphics();
    overlay.fillStyle(0x28a745, 0.95);
    overlay.fillRoundedRect(0, 0, this.config.width, this.config.height, 8);
    this.successMessage.add(overlay);

    // Success icon
    const successIcon = this.scene.add
      .text(this.config.width / 2, this.config.height / 2 - 30, '🎉', {
        fontSize: '32px',
      })
      .setOrigin(0.5);
    this.successMessage.add(successIcon);

    // Success title
    const successTitle = this.scene.add
      .text(this.config.width / 2, this.config.height / 2, 'Success!', {
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.successMessage.add(successTitle);

    // Success message
    const successText = this.scene.add
      .text(this.config.width / 2, this.config.height / 2 + 25, message, {
        fontSize: '12px',
        color: '#ffffff',
        wordWrap: { width: this.config.width - 40 },
        align: 'center',
      })
      .setOrigin(0.5);
    this.successMessage.add(successText);

    // Additional success details
    const detailText = this.scene.add
      .text(
        this.config.width / 2,
        this.config.height / 2 + 50,
        'Your move is now pending community votes',
        {
          fontSize: '10px',
          color: '#e8f5e8',
          align: 'center',
        }
      )
      .setOrigin(0.5);
    this.successMessage.add(detailText);

    // Animate in
    this.successMessage.setAlpha(0);
    this.successMessage.setScale(0.8);

    this.scene.tweens.add({
      targets: this.successMessage,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: 400,
      ease: 'Back.easeOut',
    });

    // Animate icon
    this.scene.tweens.add({
      targets: successIcon,
      scaleX: 1.2,
      scaleY: 1.2,
      duration: 200,
      yoyo: true,
      repeat: 2,
      ease: 'Power2.easeInOut',
    });

    // Auto-remove after 4 seconds with fade out
    this.scene.time.delayedCall(4000, () => {
      this.scene.tweens.add({
        targets: this.successMessage,
        alpha: 0,
        scaleX: 0.9,
        scaleY: 0.9,
        duration: 300,
        ease: 'Power2.easeIn',
        onComplete: () => {
          if (this.successMessage) {
            this.successMessage.destroy();
            this.successMessage = null as any;
          }
        },
      });
    });
  }

  private showValidationSuccess(): void {
    // Show brief validation success indicator
    const validationSuccess = this.scene.add.container(this.config.width - 60, 20);
    this.container.add(validationSuccess);

    const successBg = this.scene.add.graphics();
    successBg.fillStyle(0x28a745);
    successBg.fillCircle(0, 0, 12);
    validationSuccess.add(successBg);

    const checkmark = this.scene.add
      .text(0, 0, '✓', {
        fontSize: '14px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    validationSuccess.add(checkmark);

    // Animate in and out
    validationSuccess.setAlpha(0);
    validationSuccess.setScale(0.5);

    this.scene.tweens.add({
      targets: validationSuccess,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: 200,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.scene.time.delayedCall(1500, () => {
          this.scene.tweens.add({
            targets: validationSuccess,
            alpha: 0,
            duration: 200,
            onComplete: () => validationSuccess.destroy(),
          });
        });
      },
    });
  }

  private updateCharacterCount(
    field: 'claim' | 'reason',
    _currentLength: number,
    maxLength: number
  ): void {
    const counter = this.characterCounters[field];
    if (!counter) return;

    const { ClientValidation } = require('../utils/ClientValidation.js');
    const minLength = field === 'claim' ? 10 : 20;
    const status = ClientValidation.getCharacterStatus(
      field === 'claim' ? this.currentClaim : this.currentReason,
      minLength,
      maxLength
    );

    counter.setText(`${status.count}/${maxLength}`);
    counter.setColor(status.color);

    // Add visual indicator for status
    if (status.status === 'over') {
      // Make text blink for over limit
      this.scene.tweens.add({
        targets: counter,
        alpha: 0.5,
        duration: 500,
        yoyo: true,
        repeat: -1,
      });
    } else {
      // Stop blinking
      this.scene.tweens.killTweensOf(counter);
      counter.setAlpha(1);
    }
  }

  // Public methods
  public updateAvailableMoves(moves: Move[]): void {
    this.config.availableMoves = moves;
    this.populateRespondsToDropdown();
  }

  public updatePuzzle(puzzle: Puzzle): void {
    this.config.puzzle = puzzle;
  }

  public setVisible(visible: boolean): void {
    this.container.setVisible(visible);

    // Also hide/show HTML elements
    this.claimInput.style.display = visible ? 'block' : 'none';
    this.reasonInput.style.display = visible ? 'block' : 'none';
    this.respondsToDropdown.style.display = visible ? 'block' : 'none';
    this.submitButton.style.display = visible ? 'block' : 'none';
  }

  public destroy(): void {
    // Clean up HTML elements
    if (this.claimInput.parentNode) {
      this.claimInput.parentNode.removeChild(this.claimInput);
    }
    if (this.reasonInput.parentNode) {
      this.reasonInput.parentNode.removeChild(this.reasonInput);
    }
    if (this.respondsToDropdown.parentNode) {
      this.respondsToDropdown.parentNode.removeChild(this.respondsToDropdown);
    }
    if (this.submitButton.parentNode) {
      this.submitButton.parentNode.removeChild(this.submitButton);
    }

    // Clear timeout
    if (this.validationTimeout) {
      clearTimeout(this.validationTimeout);
    }

    // Destroy Phaser container
    this.container.destroy();
  }
}
