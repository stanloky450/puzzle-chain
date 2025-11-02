/**
 * Puzzle Configuration Interface Component
 * Provides controls for voting thresholds, timing settings, and branching permissions
 * Includes moderator-only access controls
 */

import {
  UpdatePuzzleConfigRequest,
  UpdatePuzzleConfigResponse,
} from '../../../shared/types/api.js';
import { Puzzle } from '../../../shared/types/models.js';
import { API_ENDPOINTS } from '../../../shared/constants.js';

export interface PuzzleConfigurationOptions {
  upvoteThreshold: number;
  timeWindow: number;
  allowBranching: boolean;
}

export class PuzzleConfigurationInterface {
  private container: HTMLElement;
  private puzzle: Puzzle;
  private onConfigUpdate: ((updatedPuzzle: Puzzle) => void) | undefined;
  private isModerator: boolean;

  constructor(
    container: HTMLElement,
    puzzle: Puzzle,
    isModerator: boolean = false,
    onConfigUpdate?: (updatedPuzzle: Puzzle) => void
  ) {
    this.container = container;
    this.puzzle = puzzle;
    this.isModerator = isModerator;
    this.onConfigUpdate = onConfigUpdate;

    this.render();
  }

  private render(): void {
    this.container.innerHTML = '';

    // Check moderator access
    if (!this.isModerator) {
      this.renderAccessDenied();
      return;
    }

    const configPanel = document.createElement('div');
    configPanel.className = 'puzzle-config-panel';
    configPanel.innerHTML = `
      <div class="config-header">
        <h3>Puzzle Configuration</h3>
        <p class="config-description">Configure voting thresholds, timing, and branching permissions for this puzzle.</p>
      </div>
      
      <form class="config-form" id="puzzleConfigForm">
        ${this.renderVotingThresholdControls()}
        ${this.renderTimingControls()}
        ${this.renderBranchingControls()}
        ${this.renderActionButtons()}
      </form>
      
      <div class="config-status" id="configStatus"></div>
    `;

    this.container.appendChild(configPanel);
    this.attachEventListeners();
    this.applyStyles();
  }

  private renderAccessDenied(): void {
    const accessDenied = document.createElement('div');
    accessDenied.className = 'access-denied';
    accessDenied.innerHTML = `
      <div class="access-denied-content">
        <h3>Access Restricted</h3>
        <p>Only moderators can access puzzle configuration settings.</p>
        <div class="access-denied-icon">🔒</div>
      </div>
    `;
    this.container.appendChild(accessDenied);
  }

  private renderVotingThresholdControls(): string {
    return `
      <div class="config-section">
        <h4>Voting Threshold Settings</h4>
        <p class="section-description">Configure how many upvotes a move needs to be accepted.</p>
        
        <div class="form-group">
          <label for="upvoteThreshold">Upvote Threshold:</label>
          <div class="threshold-input-group">
            <input 
              type="number" 
              id="upvoteThreshold" 
              name="upvoteThreshold" 
              value="${this.puzzle.config.upvoteThreshold}"
              min="1" 
              max="100" 
              step="1"
              class="threshold-input"
            />
            <span class="input-suffix">upvotes</span>
          </div>
          <div class="form-help">
            Moves need this many net upvotes to be automatically accepted.
            <br>Recommended: 3-10 for small communities, 10-25 for larger ones.
          </div>
        </div>

        <div class="threshold-presets">
          <span class="presets-label">Quick presets:</span>
          <button type="button" class="preset-btn" data-threshold="3">Small (3)</button>
          <button type="button" class="preset-btn" data-threshold="10">Medium (10)</button>
          <button type="button" class="preset-btn" data-threshold="25">Large (25)</button>
        </div>
      </div>
    `;
  }

  private renderTimingControls(): string {
    return `
      <div class="config-section">
        <h4>Timing Settings</h4>
        <p class="section-description">Configure time-based acceptance rules for moves.</p>
        
        <div class="form-group">
          <label for="timeWindow">Time Window:</label>
          <div class="time-input-group">
            <input 
              type="number" 
              id="timeWindow" 
              name="timeWindow" 
              value="${this.puzzle.config.timeWindow}"
              min="1" 
              max="168" 
              step="1"
              class="time-input"
            />
            <span class="input-suffix">hours</span>
          </div>
          <div class="form-help">
            After this time, moves with positive votes may be accepted even if they don't reach the upvote threshold.
            <br>Recommended: 24-72 hours for active communities.
          </div>
        </div>

        <div class="time-presets">
          <span class="presets-label">Quick presets:</span>
          <button type="button" class="preset-btn" data-time="24">1 Day</button>
          <button type="button" class="preset-btn" data-time="48">2 Days</button>
          <button type="button" class="preset-btn" data-time="72">3 Days</button>
          <button type="button" class="preset-btn" data-time="168">1 Week</button>
        </div>
      </div>
    `;
  }

  private renderBranchingControls(): string {
    return `
      <div class="config-section">
        <h4>Branching Permissions</h4>
        <p class="section-description">Control whether players can create alternative reasoning paths.</p>
        
        <div class="form-group">
          <div class="checkbox-group">
            <input 
              type="checkbox" 
              id="allowBranching" 
              name="allowBranching" 
              ${this.puzzle.config.allowBranching ? 'checked' : ''}
              class="branching-checkbox"
            />
            <label for="allowBranching" class="checkbox-label">
              <span class="checkbox-text">Allow Branching</span>
              <span class="checkbox-description">
                Players can respond to any previous move, creating alternative solution paths
              </span>
            </label>
          </div>
        </div>

        <div class="branching-info ${this.puzzle.config.allowBranching ? 'visible' : 'hidden'}">
          <div class="info-box">
            <strong>Branching Enabled:</strong>
            <ul>
              <li>Players can create alternative reasoning paths</li>
              <li>Multiple solutions can be explored simultaneously</li>
              <li>Increases complexity but allows more creative problem-solving</li>
            </ul>
          </div>
        </div>
      </div>
    `;
  }

  private renderActionButtons(): string {
    return `
      <div class="config-actions">
        <button type="submit" class="save-config-btn" id="saveConfigBtn">
          <span class="btn-text">Save Configuration</span>
          <span class="btn-loading hidden">Saving...</span>
        </button>
        <button type="button" class="reset-config-btn" id="resetConfigBtn">
          Reset to Defaults
        </button>
        <button type="button" class="preview-config-btn" id="previewConfigBtn">
          Preview Changes
        </button>
      </div>
    `;
  }

  private attachEventListeners(): void {
    const form = this.container.querySelector('#puzzleConfigForm') as HTMLFormElement;
    const resetBtn = this.container.querySelector('#resetConfigBtn') as HTMLButtonElement;
    const previewBtn = this.container.querySelector('#previewConfigBtn') as HTMLButtonElement;
    const branchingCheckbox = this.container.querySelector('#allowBranching') as HTMLInputElement;

    // Form submission
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleSaveConfiguration();
    });

    // Reset button
    resetBtn?.addEventListener('click', () => {
      this.handleResetConfiguration();
    });

    // Preview button
    previewBtn?.addEventListener('click', () => {
      this.handlePreviewConfiguration();
    });

    // Branching checkbox toggle
    branchingCheckbox?.addEventListener('change', () => {
      this.toggleBranchingInfo();
    });

    // Threshold presets
    this.container.querySelectorAll('[data-threshold]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const threshold = (e.target as HTMLElement).dataset.threshold;
        if (threshold) {
          const input = this.container.querySelector('#upvoteThreshold') as HTMLInputElement;
          input.value = threshold;
        }
      });
    });

    // Time presets
    this.container.querySelectorAll('[data-time]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const time = (e.target as HTMLElement).dataset.time;
        if (time) {
          const input = this.container.querySelector('#timeWindow') as HTMLInputElement;
          input.value = time;
        }
      });
    });

    // Real-time validation
    const inputs = this.container.querySelectorAll('input[type="number"]');
    inputs.forEach((input) => {
      input.addEventListener('input', () => {
        this.validateInput(input as HTMLInputElement);
      });
    });
  }

  private toggleBranchingInfo(): void {
    const checkbox = this.container.querySelector('#allowBranching') as HTMLInputElement;
    const info = this.container.querySelector('.branching-info') as HTMLElement;

    if (checkbox.checked) {
      info.classList.remove('hidden');
      info.classList.add('visible');
    } else {
      info.classList.remove('visible');
      info.classList.add('hidden');
    }
  }

  private validateInput(input: HTMLInputElement): void {
    const value = parseInt(input.value);
    let isValid = true;
    let errorMessage = '';

    switch (input.name) {
      case 'upvoteThreshold':
        if (value < 1 || value > 100) {
          isValid = false;
          errorMessage = 'Upvote threshold must be between 1 and 100';
        }
        break;
      case 'timeWindow':
        if (value < 1 || value > 168) {
          isValid = false;
          errorMessage = 'Time window must be between 1 and 168 hours (1 week)';
        }
        break;
    }

    // Update input styling
    input.classList.toggle('invalid', !isValid);

    // Show/hide error message
    let errorElement = input.parentElement?.querySelector('.input-error') as HTMLElement;
    if (!isValid && !errorElement) {
      errorElement = document.createElement('div');
      errorElement.className = 'input-error';
      input.parentElement?.appendChild(errorElement);
    }

    if (errorElement) {
      errorElement.textContent = errorMessage;
      errorElement.style.display = isValid ? 'none' : 'block';
    }
  }

  private async handleSaveConfiguration(): Promise<void> {
    const saveBtn = this.container.querySelector('#saveConfigBtn') as HTMLButtonElement;
    const btnText = saveBtn.querySelector('.btn-text') as HTMLElement;
    const btnLoading = saveBtn.querySelector('.btn-loading') as HTMLElement;

    try {
      // Show loading state
      saveBtn.disabled = true;
      btnText.classList.add('hidden');
      btnLoading.classList.remove('hidden');

      // Get form data
      const formData = new FormData(
        this.container.querySelector('#puzzleConfigForm') as HTMLFormElement
      );
      const config: PuzzleConfigurationOptions = {
        upvoteThreshold: parseInt(formData.get('upvoteThreshold') as string),
        timeWindow: parseInt(formData.get('timeWindow') as string),
        allowBranching: formData.get('allowBranching') === 'on',
      };

      // Validate configuration
      const validation = this.validateConfiguration(config);
      if (!validation.isValid) {
        throw new Error(validation.errors.join(', '));
      }

      // Send update request
      const updateRequest: UpdatePuzzleConfigRequest = { config };
      const response = await fetch(
        API_ENDPOINTS.UPDATE_PUZZLE_CONFIG.replace(':id', this.puzzle.id),
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(updateRequest),
        }
      );

      const result: UpdatePuzzleConfigResponse = await response.json();

      if (result.status === 'success' && result.data) {
        // Update local puzzle data
        this.puzzle = result.data;

        // Show success message
        this.showStatus('Configuration saved successfully!', 'success');

        // Notify parent component
        if (this.onConfigUpdate) {
          this.onConfigUpdate(this.puzzle);
        }
      } else {
        throw new Error(result.error?.message || 'Failed to save configuration');
      }
    } catch (error) {
      console.error('Failed to save configuration:', error);
      this.showStatus(
        `Failed to save configuration: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'error'
      );
    } finally {
      // Reset button state
      saveBtn.disabled = false;
      btnText.classList.remove('hidden');
      btnLoading.classList.add('hidden');
    }
  }

  private handleResetConfiguration(): void {
    const defaultConfig = {
      upvoteThreshold: 10,
      timeWindow: 48,
      allowBranching: true,
    };

    // Update form inputs
    (this.container.querySelector('#upvoteThreshold') as HTMLInputElement).value =
      defaultConfig.upvoteThreshold.toString();
    (this.container.querySelector('#timeWindow') as HTMLInputElement).value =
      defaultConfig.timeWindow.toString();
    (this.container.querySelector('#allowBranching') as HTMLInputElement).checked =
      defaultConfig.allowBranching;

    // Update branching info visibility
    this.toggleBranchingInfo();

    this.showStatus('Configuration reset to defaults', 'info');
  }

  private handlePreviewConfiguration(): void {
    const formData = new FormData(
      this.container.querySelector('#puzzleConfigForm') as HTMLFormElement
    );
    const config: PuzzleConfigurationOptions = {
      upvoteThreshold: parseInt(formData.get('upvoteThreshold') as string),
      timeWindow: parseInt(formData.get('timeWindow') as string),
      allowBranching: formData.get('allowBranching') === 'on',
    };

    const preview = `
      <strong>Configuration Preview:</strong><br>
      • Moves need ${config.upvoteThreshold} upvotes to be accepted<br>
      • Time window: ${config.timeWindow} hours<br>
      • Branching: ${config.allowBranching ? 'Enabled' : 'Disabled'}<br>
      <br>
      <em>Click "Save Configuration" to apply these changes.</em>
    `;

    this.showStatus(preview, 'info');
  }

  private validateConfiguration(config: PuzzleConfigurationOptions): {
    isValid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    if (config.upvoteThreshold < 1 || config.upvoteThreshold > 100) {
      errors.push('Upvote threshold must be between 1 and 100');
    }

    if (config.timeWindow < 1 || config.timeWindow > 168) {
      errors.push('Time window must be between 1 and 168 hours');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  private showStatus(message: string, type: 'success' | 'error' | 'info'): void {
    const statusDiv = this.container.querySelector('#configStatus') as HTMLElement;
    statusDiv.innerHTML = message;
    statusDiv.className = `config-status ${type}`;
    statusDiv.style.display = 'block';

    // Auto-hide after 5 seconds for success/info messages
    if (type !== 'error') {
      setTimeout(() => {
        statusDiv.style.display = 'none';
      }, 5000);
    }
  }

  private applyStyles(): void {
    const style = document.createElement('style');
    style.textContent = `
      .puzzle-config-panel {
        max-width: 800px;
        margin: 0 auto;
        padding: 20px;
        background: #ffffff;
        border-radius: 12px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }

      .config-header {
        margin-bottom: 30px;
        text-align: center;
      }

      .config-header h3 {
        margin: 0 0 10px 0;
        color: #2c3e50;
        font-size: 24px;
        font-weight: 600;
      }

      .config-description {
        margin: 0;
        color: #7f8c8d;
        font-size: 16px;
      }

      .config-section {
        margin-bottom: 30px;
        padding: 20px;
        background: #f8f9fa;
        border-radius: 8px;
        border-left: 4px solid #3498db;
      }

      .config-section h4 {
        margin: 0 0 8px 0;
        color: #2c3e50;
        font-size: 18px;
        font-weight: 600;
      }

      .section-description {
        margin: 0 0 20px 0;
        color: #7f8c8d;
        font-size: 14px;
      }

      .form-group {
        margin-bottom: 20px;
      }

      .form-group label {
        display: block;
        margin-bottom: 8px;
        color: #2c3e50;
        font-weight: 500;
        font-size: 14px;
      }

      .threshold-input-group,
      .time-input-group {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .threshold-input,
      .time-input {
        padding: 10px 12px;
        border: 2px solid #e1e8ed;
        border-radius: 6px;
        font-size: 16px;
        width: 100px;
        transition: border-color 0.2s;
      }

      .threshold-input:focus,
      .time-input:focus {
        outline: none;
        border-color: #3498db;
      }

      .threshold-input.invalid,
      .time-input.invalid {
        border-color: #e74c3c;
      }

      .input-suffix {
        color: #7f8c8d;
        font-size: 14px;
        font-weight: 500;
      }

      .form-help {
        margin-top: 8px;
        color: #7f8c8d;
        font-size: 13px;
        line-height: 1.4;
      }

      .threshold-presets,
      .time-presets {
        margin-top: 12px;
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .presets-label {
        color: #7f8c8d;
        font-size: 13px;
        font-weight: 500;
      }

      .preset-btn {
        padding: 6px 12px;
        background: #ecf0f1;
        border: 1px solid #bdc3c7;
        border-radius: 4px;
        color: #2c3e50;
        font-size: 12px;
        cursor: pointer;
        transition: all 0.2s;
      }

      .preset-btn:hover {
        background: #d5dbdb;
        border-color: #95a5a6;
      }

      .checkbox-group {
        display: flex;
        align-items: flex-start;
        gap: 12px;
      }

      .branching-checkbox {
        margin-top: 4px;
        width: 18px;
        height: 18px;
        cursor: pointer;
      }

      .checkbox-label {
        cursor: pointer;
        flex: 1;
      }

      .checkbox-text {
        display: block;
        color: #2c3e50;
        font-weight: 500;
        font-size: 16px;
        margin-bottom: 4px;
      }

      .checkbox-description {
        display: block;
        color: #7f8c8d;
        font-size: 14px;
        line-height: 1.4;
      }

      .branching-info {
        margin-top: 16px;
        transition: all 0.3s ease;
      }

      .branching-info.hidden {
        opacity: 0;
        max-height: 0;
        overflow: hidden;
      }

      .branching-info.visible {
        opacity: 1;
        max-height: 200px;
      }

      .info-box {
        padding: 16px;
        background: #e8f5e8;
        border: 1px solid #27ae60;
        border-radius: 6px;
        color: #27ae60;
        font-size: 14px;
      }

      .info-box ul {
        margin: 8px 0 0 0;
        padding-left: 20px;
      }

      .info-box li {
        margin-bottom: 4px;
      }

      .config-actions {
        display: flex;
        gap: 12px;
        justify-content: center;
        margin-top: 30px;
        flex-wrap: wrap;
      }

      .save-config-btn,
      .reset-config-btn,
      .preview-config-btn {
        padding: 12px 24px;
        border: none;
        border-radius: 6px;
        font-size: 16px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;
        position: relative;
      }

      .save-config-btn {
        background: #27ae60;
        color: white;
      }

      .save-config-btn:hover:not(:disabled) {
        background: #229954;
      }

      .save-config-btn:disabled {
        background: #95a5a6;
        cursor: not-allowed;
      }

      .reset-config-btn {
        background: #95a5a6;
        color: white;
      }

      .reset-config-btn:hover {
        background: #7f8c8d;
      }

      .preview-config-btn {
        background: #3498db;
        color: white;
      }

      .preview-config-btn:hover {
        background: #2980b9;
      }

      .btn-loading.hidden,
      .btn-text.hidden {
        display: none;
      }

      .config-status {
        margin-top: 20px;
        padding: 16px;
        border-radius: 6px;
        font-size: 14px;
        line-height: 1.5;
        display: none;
      }

      .config-status.success {
        background: #d4edda;
        border: 1px solid #c3e6cb;
        color: #155724;
      }

      .config-status.error {
        background: #f8d7da;
        border: 1px solid #f5c6cb;
        color: #721c24;
      }

      .config-status.info {
        background: #d1ecf1;
        border: 1px solid #bee5eb;
        color: #0c5460;
      }

      .input-error {
        margin-top: 4px;
        color: #e74c3c;
        font-size: 12px;
        display: none;
      }

      .access-denied {
        display: flex;
        justify-content: center;
        align-items: center;
        min-height: 300px;
        text-align: center;
      }

      .access-denied-content {
        padding: 40px;
        background: #f8f9fa;
        border-radius: 12px;
        border: 2px solid #e9ecef;
      }

      .access-denied-content h3 {
        margin: 0 0 16px 0;
        color: #6c757d;
        font-size: 24px;
      }

      .access-denied-content p {
        margin: 0 0 20px 0;
        color: #6c757d;
        font-size: 16px;
      }

      .access-denied-icon {
        font-size: 48px;
        opacity: 0.5;
      }

      @media (max-width: 768px) {
        .puzzle-config-panel {
          margin: 10px;
          padding: 16px;
        }

        .config-actions {
          flex-direction: column;
        }

        .save-config-btn,
        .reset-config-btn,
        .preview-config-btn {
          width: 100%;
        }

        .threshold-presets,
        .time-presets {
          justify-content: center;
        }
      }
    `;

    // Remove existing styles for this component
    const existingStyle = document.querySelector('style[data-component="puzzle-config"]');
    if (existingStyle) {
      existingStyle.remove();
    }

    style.setAttribute('data-component', 'puzzle-config');
    document.head.appendChild(style);
  }

  public updatePuzzle(puzzle: Puzzle): void {
    this.puzzle = puzzle;
    this.render();
  }

  public destroy(): void {
    // Remove event listeners and clean up
    this.container.innerHTML = '';

    // Remove component styles
    const style = document.querySelector('style[data-component="puzzle-config"]');
    if (style) {
      style.remove();
    }
  }
}
