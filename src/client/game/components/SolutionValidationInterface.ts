/**
 * Solution Validation Interface Component
 * Interface for moderators to validate proposed puzzle solutions
 * Provides tools for reviewing solution claims and paths
 */

import { ModeratorAccess, getModeratorAccess } from '../utils/ModeratorAccess.js';
import { Puzzle, Move } from '../../../shared/types/models.js';
import { ValidateSolutionResponse, GetMovesResponse } from '../../../shared/types/api.js';
import { API_ENDPOINTS } from '../../../shared/constants.js';

export interface SolutionValidationOptions {
  showSolutionPath: boolean;
  showConstraintCheck: boolean;
  allowQuickApproval: boolean;
}

export class SolutionValidationInterface {
  private container: HTMLElement;
  private puzzle: Puzzle;
  private moderatorAccess: ModeratorAccess;
  private options: SolutionValidationOptions;
  private moves: Move[] = [];
  private solutionClaim = '';
  private solutionPath: string[] = [];
  private validationResult: any = null;
  private onSolutionValidated: ((isValid: boolean, puzzle: Puzzle) => void) | undefined;

  constructor(
    container: HTMLElement,
    puzzle: Puzzle,
    options: Partial<SolutionValidationOptions> = {},
    onSolutionValidated?: (isValid: boolean, puzzle: Puzzle) => void
  ) {
    this.container = container;
    this.puzzle = puzzle;
    this.moderatorAccess = getModeratorAccess();
    this.onSolutionValidated = onSolutionValidated;

    this.options = {
      showSolutionPath: true,
      showConstraintCheck: true,
      allowQuickApproval: true,
      ...options,
    };

    this.initialize();
  }

  private async initialize(): Promise<void> {
    await this.moderatorAccess.initialize();
    await this.loadMoves();
    this.render();
  }

  private render(): void {
    this.container.innerHTML = '';

    if (!this.moderatorAccess.canValidateSolutions()) {
      this.renderAccessDenied();
      return;
    }

    const validationPanel = document.createElement('div');
    validationPanel.className = 'solution-validation-panel';

    validationPanel.innerHTML = `
      <div class="validation-header">
        <h2>Solution Validation</h2>
        <div class="puzzle-info">
          <span class="puzzle-id">Puzzle: ${this.puzzle.id}</span>
          <span class="puzzle-status status-${this.puzzle.status}">${this.puzzle.status.toUpperCase()}</span>
        </div>
      </div>

      <div class="validation-content">
        ${this.renderPuzzleContext()}
        ${this.renderSolutionInput()}
        ${this.options.showSolutionPath ? this.renderSolutionPath() : ''}
        ${this.renderValidationResults()}
        ${this.renderValidationActions()}
      </div>

      <div class="validation-status" id="validationStatus" style="display: none;"></div>
    `;

    this.container.appendChild(validationPanel);
    this.attachEventListeners();
    this.applyStyles();
  }

  private renderAccessDenied(): void {
    const accessDenied = document.createElement('div');
    accessDenied.className = 'access-denied';
    accessDenied.innerHTML = `
      <div class="access-denied-content">
        <h3>Solution Validation Access Required</h3>
        <p>This solution validation interface is only available to moderators with solution validation permissions.</p>
        <div class="access-denied-icon">🔐</div>
      </div>
    `;
    this.container.appendChild(accessDenied);
  }

  private renderPuzzleContext(): string {
    return `
      <div class="puzzle-context">
        <h3>Puzzle Context</h3>
        
        <div class="context-section">
          <h4>Story</h4>
          <div class="story-text">${this.puzzle.seed.story}</div>
        </div>

        <div class="context-section">
          <h4>Constraints</h4>
          <ul class="constraints-list">
            ${this.puzzle.seed.constraints.map((constraint) => `<li>${constraint}</li>`).join('')}
          </ul>
        </div>

        <div class="context-section">
          <h4>Win Condition</h4>
          <div class="win-condition">${this.puzzle.seed.winCondition}</div>
        </div>
      </div>
    `;
  }

  private renderSolutionInput(): string {
    return `
      <div class="solution-input">
        <h3>Proposed Solution</h3>
        
        <div class="input-section">
          <label for="solutionClaim">Solution Claim:</label>
          <textarea 
            id="solutionClaim" 
            class="solution-textarea"
            placeholder="Enter the proposed solution claim that addresses the win condition..."
            rows="4"
          >${this.solutionClaim}</textarea>
        </div>

        <div class="input-actions">
          <button class="validate-btn" id="validateSolutionBtn">
            <span class="btn-icon">🔍</span>
            Validate Solution
          </button>
          <button class="clear-btn" id="clearSolutionBtn">
            <span class="btn-icon">🗑️</span>
            Clear
          </button>
        </div>
      </div>
    `;
  }

  private renderSolutionPath(): string {
    const acceptedMoves = this.moves.filter((move) => move.status === 'accepted');

    return `
      <div class="solution-path">
        <h3>Solution Path</h3>
        
        <div class="path-instructions">
          <p>Select the moves that form the logical path to the solution. Moves must be in logical order.</p>
        </div>

        <div class="moves-selection">
          <div class="available-moves">
            <h4>Available Moves (${acceptedMoves.length})</h4>
            <div class="moves-list" id="availableMoves">
              ${acceptedMoves.map((move) => this.renderMoveOption(move, false)).join('')}
            </div>
          </div>

          <div class="path-controls">
            <button class="path-btn" id="addToPathBtn" disabled>
              <span class="btn-icon">➡️</span>
              Add to Path
            </button>
            <button class="path-btn" id="removeFromPathBtn" disabled>
              <span class="btn-icon">⬅️</span>
              Remove from Path
            </button>
            <button class="path-btn" id="clearPathBtn">
              <span class="btn-icon">🗑️</span>
              Clear Path
            </button>
          </div>

          <div class="selected-path">
            <h4>Solution Path (${this.solutionPath.length} moves)</h4>
            <div class="path-list" id="solutionPathList">
              ${this.renderSolutionPathList()}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private renderMoveOption(move: Move, isSelected: boolean): string {
    return `
      <div class="move-option ${isSelected ? 'selected' : ''}" data-move-id="${move.id}">
        <div class="move-header">
          <span class="move-number">Move ${move.moveNumber}</span>
          <span class="move-status status-${move.status}">${move.status}</span>
        </div>
        <div class="move-claim">${move.claim}</div>
        <div class="move-reason">Reason: ${move.reason}</div>
        <div class="move-responds">Responds to: ${move.respondsTo}</div>
      </div>
    `;
  }

  private renderSolutionPathList(): string {
    if (this.solutionPath.length === 0) {
      return '<div class="empty-path">No moves selected for solution path</div>';
    }

    return this.solutionPath
      .map((moveId, index) => {
        const move = this.moves.find((m) => m.id === moveId);
        if (!move) return '';

        return `
          <div class="path-move" data-move-id="${moveId}">
            <div class="path-index">${index + 1}</div>
            <div class="path-move-content">
              <div class="path-move-header">
                <span class="move-number">Move ${move.moveNumber}</span>
              </div>
              <div class="path-move-claim">${move.claim}</div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  private renderValidationResults(): string {
    if (!this.validationResult) {
      return `
        <div class="validation-results" style="display: none;" id="validationResults">
          <!-- Results will be populated after validation -->
        </div>
      `;
    }

    const { isValid, satisfiesWinCondition, errors } = this.validationResult;

    return `
      <div class="validation-results" id="validationResults">
        <h3>Validation Results</h3>
        
        <div class="result-summary">
          <div class="result-item">
            <span class="result-label">Overall Validity:</span>
            <span class="result-value ${isValid ? 'valid' : 'invalid'}">
              ${isValid ? '✅ Valid' : '❌ Invalid'}
            </span>
          </div>
          
          <div class="result-item">
            <span class="result-label">Satisfies Win Condition:</span>
            <span class="result-value ${satisfiesWinCondition ? 'valid' : 'invalid'}">
              ${satisfiesWinCondition ? '✅ Yes' : '❌ No'}
            </span>
          </div>
        </div>

        ${
          errors && errors.length > 0
            ? `
          <div class="validation-errors">
            <h4>Validation Errors</h4>
            <ul class="error-list">
              ${errors.map((error: string) => `<li>${error}</li>`).join('')}
            </ul>
          </div>
        `
            : ''
        }

        ${this.options.showConstraintCheck ? this.renderConstraintCheck() : ''}
      </div>
    `;
  }

  private renderConstraintCheck(): string {
    return `
      <div class="constraint-check">
        <h4>Constraint Compliance</h4>
        <div class="constraint-items">
          ${this.puzzle.seed.constraints
            .map(
              (constraint) => `
            <div class="constraint-item">
              <div class="constraint-text">${constraint}</div>
              <div class="constraint-status">
                <span class="status-indicator unknown">❓ Needs Review</span>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  private renderValidationActions(): string {
    const canApprove = this.validationResult?.isValid && this.moderatorAccess.canApproveSolutions();

    return `
      <div class="validation-actions">
        <h3>Moderator Actions</h3>
        
        <div class="action-buttons">
          ${
            canApprove
              ? `
            <button class="action-btn approve-btn" id="approveSolutionBtn">
              <span class="btn-icon">✅</span>
              Approve Solution
            </button>
          `
              : ''
          }
          
          <button class="action-btn reject-btn" id="rejectSolutionBtn">
            <span class="btn-icon">❌</span>
            Reject Solution
          </button>
          
          <button class="action-btn review-btn" id="requestReviewBtn">
            <span class="btn-icon">👥</span>
            Request Additional Review
          </button>
          
          <button class="action-btn export-btn" id="exportValidationBtn">
            <span class="btn-icon">📊</span>
            Export Validation Report
          </button>
        </div>

        <div class="action-notes">
          <label for="moderatorNotes">Moderator Notes:</label>
          <textarea 
            id="moderatorNotes" 
            class="notes-textarea"
            placeholder="Add notes about this validation decision..."
            rows="3"
          ></textarea>
        </div>
      </div>
    `;
  }

  private attachEventListeners(): void {
    // Solution validation
    const validateBtn = this.container.querySelector('#validateSolutionBtn');
    validateBtn?.addEventListener('click', () => {
      this.validateSolution();
    });

    // Clear solution
    const clearBtn = this.container.querySelector('#clearSolutionBtn');
    clearBtn?.addEventListener('click', () => {
      this.clearSolution();
    });

    // Move selection for solution path
    if (this.options.showSolutionPath) {
      this.container.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        const moveOption = target.closest('.move-option') as HTMLElement;

        if (moveOption) {
          this.toggleMoveSelection(moveOption);
        }
      });

      // Path control buttons
      const addToPathBtn = this.container.querySelector('#addToPathBtn');
      const removeFromPathBtn = this.container.querySelector('#removeFromPathBtn');
      const clearPathBtn = this.container.querySelector('#clearPathBtn');

      addToPathBtn?.addEventListener('click', () => {
        this.addSelectedMovesToPath();
      });

      removeFromPathBtn?.addEventListener('click', () => {
        this.removeSelectedMovesFromPath();
      });

      clearPathBtn?.addEventListener('click', () => {
        this.clearSolutionPath();
      });
    }

    // Moderator actions
    const approveBtn = this.container.querySelector('#approveSolutionBtn');
    const rejectBtn = this.container.querySelector('#rejectSolutionBtn');
    const reviewBtn = this.container.querySelector('#requestReviewBtn');
    const exportBtn = this.container.querySelector('#exportValidationBtn');

    approveBtn?.addEventListener('click', () => {
      this.approveSolution();
    });

    rejectBtn?.addEventListener('click', () => {
      this.rejectSolution();
    });

    reviewBtn?.addEventListener('click', () => {
      this.requestAdditionalReview();
    });

    exportBtn?.addEventListener('click', () => {
      this.exportValidationReport();
    });
  }

  private async loadMoves(): Promise<void> {
    try {
      const response = await fetch(API_ENDPOINTS.GET_MOVES.replace(':puzzleId', this.puzzle.id));
      const result: GetMovesResponse = await response.json();

      if (result.status === 'success' && result.data) {
        this.moves = result.data.map((move) => ({
          ...move,
          submittedAt: new Date(move.submittedAt),
        }));
      } else {
        throw new Error(result.error?.message || 'Failed to load moves');
      }
    } catch (error: any) {
      console.error('Error loading moves:', error);
      this.showStatusMessage('Failed to load puzzle moves', 'error');
    }
  }

  private async validateSolution(): Promise<void> {
    const solutionTextarea = this.container.querySelector('#solutionClaim') as HTMLTextAreaElement;
    this.solutionClaim = solutionTextarea?.value.trim() || '';

    if (!this.solutionClaim) {
      this.showStatusMessage('Please enter a solution claim', 'warning');
      return;
    }

    if (this.options.showSolutionPath && this.solutionPath.length === 0) {
      this.showStatusMessage('Please select moves for the solution path', 'warning');
      return;
    }

    try {
      const response = await fetch(
        API_ENDPOINTS.VALIDATE_PUZZLE_SOLUTION.replace(':id', this.puzzle.id),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            solutionClaim: this.solutionClaim,
            solutionPath: this.solutionPath,
          }),
        }
      );

      const result: ValidateSolutionResponse = await response.json();

      if (result.status === 'success' && result.data) {
        this.validationResult = result.data;
        this.updateValidationResults();
        this.showStatusMessage('Solution validation completed', 'success');
      } else {
        throw new Error(result.error?.message || 'Validation failed');
      }
    } catch (error: any) {
      console.error('Error validating solution:', error);
      this.showStatusMessage('Failed to validate solution', 'error');
    }
  }

  private clearSolution(): void {
    const solutionTextarea = this.container.querySelector('#solutionClaim') as HTMLTextAreaElement;
    if (solutionTextarea) {
      solutionTextarea.value = '';
    }

    this.solutionClaim = '';
    this.validationResult = null;

    const resultsDiv = this.container.querySelector('#validationResults') as HTMLElement;
    if (resultsDiv) {
      resultsDiv.style.display = 'none';
    }
  }

  private toggleMoveSelection(moveOption: HTMLElement): void {
    moveOption.classList.toggle('selected');
    this.updatePathControlButtons();
  }

  private updatePathControlButtons(): void {
    const selectedMoves = this.container.querySelectorAll('.move-option.selected');
    const addBtn = this.container.querySelector('#addToPathBtn') as HTMLButtonElement;
    const removeBtn = this.container.querySelector('#removeFromPathBtn') as HTMLButtonElement;

    if (addBtn) {
      addBtn.disabled = selectedMoves.length === 0;
    }

    if (removeBtn) {
      removeBtn.disabled = selectedMoves.length === 0;
    }
  }

  private addSelectedMovesToPath(): void {
    const selectedMoves = this.container.querySelectorAll('.move-option.selected');

    selectedMoves.forEach((moveElement) => {
      const moveId = (moveElement as HTMLElement).dataset.moveId;
      if (moveId && !this.solutionPath.includes(moveId)) {
        this.solutionPath.push(moveId);
      }
      moveElement.classList.remove('selected');
    });

    this.updateSolutionPathDisplay();
    this.updatePathControlButtons();
  }

  private removeSelectedMovesFromPath(): void {
    const selectedMoves = this.container.querySelectorAll('.path-move.selected');

    selectedMoves.forEach((moveElement) => {
      const moveId = (moveElement as HTMLElement).dataset.moveId;
      if (moveId) {
        const index = this.solutionPath.indexOf(moveId);
        if (index !== -1) {
          this.solutionPath.splice(index, 1);
        }
      }
    });

    this.updateSolutionPathDisplay();
  }

  private clearSolutionPath(): void {
    this.solutionPath = [];
    this.updateSolutionPathDisplay();

    // Clear all selections
    this.container.querySelectorAll('.move-option.selected').forEach((element) => {
      element.classList.remove('selected');
    });

    this.updatePathControlButtons();
  }

  private updateSolutionPathDisplay(): void {
    const pathList = this.container.querySelector('#solutionPathList');
    if (pathList) {
      pathList.innerHTML = this.renderSolutionPathList();
    }
  }

  private updateValidationResults(): void {
    const resultsDiv = this.container.querySelector('#validationResults') as HTMLElement;
    if (resultsDiv) {
      resultsDiv.innerHTML = this.renderValidationResults()
        .replace('<div class="validation-results" id="validationResults">', '')
        .replace('</div>', '');
      resultsDiv.style.display = 'block';
    }
  }

  private async approveSolution(): Promise<void> {
    if (!this.validationResult?.isValid) {
      this.showStatusMessage('Cannot approve invalid solution', 'error');
      return;
    }

    const notes =
      (this.container.querySelector('#moderatorNotes') as HTMLTextAreaElement)?.value || '';

    if (
      confirm(
        'Are you sure you want to approve this solution? This will mark the puzzle as solved.'
      )
    ) {
      try {
        // In a real implementation, this would call an API to approve the solution
        // For now, we'll simulate the approval
        console.log('Approving solution:', {
          puzzleId: this.puzzle.id,
          solutionClaim: this.solutionClaim,
          solutionPath: this.solutionPath,
          moderatorNotes: notes,
        });

        this.puzzle.status = 'solved';
        this.puzzle.solvedAt = new Date();

        this.onSolutionValidated?.(true, this.puzzle);
        this.showStatusMessage('Solution approved successfully', 'success');
      } catch (error: any) {
        console.error('Error approving solution:', error);
        this.showStatusMessage('Failed to approve solution', 'error');
      }
    }
  }

  private rejectSolution(): void {
    const notes =
      (this.container.querySelector('#moderatorNotes') as HTMLTextAreaElement)?.value || '';

    if (!notes.trim()) {
      this.showStatusMessage('Please provide notes explaining the rejection', 'warning');
      return;
    }

    if (confirm('Are you sure you want to reject this solution?')) {
      try {
        // In a real implementation, this would call an API to reject the solution
        console.log('Rejecting solution:', {
          puzzleId: this.puzzle.id,
          solutionClaim: this.solutionClaim,
          moderatorNotes: notes,
        });

        this.onSolutionValidated?.(false, this.puzzle);
        this.showStatusMessage('Solution rejected', 'info');
      } catch (error: any) {
        console.error('Error rejecting solution:', error);
        this.showStatusMessage('Failed to reject solution', 'error');
      }
    }
  }

  private requestAdditionalReview(): void {
    const notes =
      (this.container.querySelector('#moderatorNotes') as HTMLTextAreaElement)?.value || '';

    try {
      // In a real implementation, this would notify other moderators
      console.log('Requesting additional review:', {
        puzzleId: this.puzzle.id,
        solutionClaim: this.solutionClaim,
        moderatorNotes: notes,
      });

      this.showStatusMessage('Additional review requested', 'info');
    } catch (error: any) {
      console.error('Error requesting review:', error);
      this.showStatusMessage('Failed to request additional review', 'error');
    }
  }

  private exportValidationReport(): void {
    const reportData = {
      puzzle: this.puzzle,
      solutionClaim: this.solutionClaim,
      solutionPath: this.solutionPath,
      validationResult: this.validationResult,
      moderatorNotes:
        (this.container.querySelector('#moderatorNotes') as HTMLTextAreaElement)?.value || '',
      exportedAt: new Date().toISOString(),
      exportedBy: this.moderatorAccess.getUserContext()?.username || 'Unknown',
    };

    const dataStr = JSON.stringify(reportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `solution-validation-${this.puzzle.id}-${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    this.showStatusMessage('Validation report exported', 'success');
  }

  private showStatusMessage(message: string, type: 'success' | 'error' | 'warning' | 'info'): void {
    const statusElement = this.container.querySelector('#validationStatus') as HTMLElement;
    if (statusElement) {
      statusElement.textContent = message;
      statusElement.className = `validation-status ${type}`;
      statusElement.style.display = 'block';

      // Auto-hide after 5 seconds
      setTimeout(() => {
        statusElement.style.display = 'none';
      }, 5000);
    }
  }

  private applyStyles(): void {
    const style = document.createElement('style');
    style.textContent = `
      .solution-validation-panel {
        max-width: 1200px;
        margin: 0 auto;
        padding: 20px;
        background: #ffffff;
        border-radius: 12px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }

      .validation-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 30px;
        padding-bottom: 20px;
        border-bottom: 2px solid #ecf0f1;
      }

      .validation-header h2 {
        margin: 0;
        color: #2c3e50;
        font-size: 28px;
        font-weight: 600;
      }

      .puzzle-info {
        display: flex;
        align-items: center;
        gap: 16px;
      }

      .puzzle-id {
        color: #7f8c8d;
        font-size: 14px;
        font-family: monospace;
      }

      .puzzle-status {
        padding: 6px 12px;
        border-radius: 20px;
        font-size: 12px;
        font-weight: 600;
        text-transform: uppercase;
      }

      .status-active {
        background: #d4edda;
        color: #155724;
      }

      .status-solved {
        background: #cce5ff;
        color: #004085;
      }

      .status-abandoned {
        background: #f8d7da;
        color: #721c24;
      }

      .validation-content > div {
        margin-bottom: 30px;
      }

      .puzzle-context {
        background: #f8f9fa;
        padding: 20px;
        border-radius: 8px;
        border-left: 4px solid #17a2b8;
      }

      .puzzle-context h3 {
        margin: 0 0 20px 0;
        color: #2c3e50;
        font-size: 20px;
        font-weight: 600;
      }

      .context-section {
        margin-bottom: 20px;
      }

      .context-section:last-child {
        margin-bottom: 0;
      }

      .context-section h4 {
        margin: 0 0 8px 0;
        color: #495057;
        font-size: 16px;
        font-weight: 600;
      }

      .story-text,
      .win-condition {
        padding: 12px;
        background: white;
        border-radius: 6px;
        border: 1px solid #dee2e6;
        color: #495057;
        line-height: 1.5;
      }

      .constraints-list {
        margin: 0;
        padding: 12px 12px 12px 32px;
        background: white;
        border-radius: 6px;
        border: 1px solid #dee2e6;
      }

      .constraints-list li {
        margin-bottom: 8px;
        color: #495057;
        line-height: 1.4;
      }

      .constraints-list li:last-child {
        margin-bottom: 0;
      }

      .solution-input {
        background: #fff3cd;
        padding: 20px;
        border-radius: 8px;
        border-left: 4px solid #ffc107;
      }

      .solution-input h3 {
        margin: 0 0 20px 0;
        color: #2c3e50;
        font-size: 20px;
        font-weight: 600;
      }

      .input-section {
        margin-bottom: 16px;
      }

      .input-section label {
        display: block;
        margin-bottom: 8px;
        color: #495057;
        font-weight: 600;
      }

      .solution-textarea {
        width: 100%;
        padding: 12px;
        border: 1px solid #ced4da;
        border-radius: 6px;
        font-size: 14px;
        font-family: inherit;
        resize: vertical;
        min-height: 100px;
      }

      .solution-textarea:focus {
        outline: none;
        border-color: #80bdff;
        box-shadow: 0 0 0 0.2rem rgba(0, 123, 255, 0.25);
      }

      .input-actions {
        display: flex;
        gap: 12px;
      }

      .validate-btn,
      .clear-btn {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 16px;
        border: none;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;
      }

      .validate-btn {
        background: #28a745;
        color: white;
      }

      .validate-btn:hover {
        background: #218838;
      }

      .clear-btn {
        background: #6c757d;
        color: white;
      }

      .clear-btn:hover {
        background: #5a6268;
      }

      .solution-path {
        background: #e7f3ff;
        padding: 20px;
        border-radius: 8px;
        border-left: 4px solid #007bff;
      }

      .solution-path h3 {
        margin: 0 0 16px 0;
        color: #2c3e50;
        font-size: 20px;
        font-weight: 600;
      }

      .path-instructions {
        margin-bottom: 20px;
        padding: 12px;
        background: rgba(255, 255, 255, 0.7);
        border-radius: 6px;
        color: #495057;
        font-size: 14px;
      }

      .moves-selection {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        gap: 20px;
        align-items: start;
      }

      .available-moves h4,
      .selected-path h4 {
        margin: 0 0 12px 0;
        color: #495057;
        font-size: 16px;
        font-weight: 600;
      }

      .moves-list,
      .path-list {
        max-height: 400px;
        overflow-y: auto;
        border: 1px solid #dee2e6;
        border-radius: 6px;
        background: white;
      }

      .move-option {
        padding: 12px;
        border-bottom: 1px solid #e9ecef;
        cursor: pointer;
        transition: all 0.2s;
      }

      .move-option:last-child {
        border-bottom: none;
      }

      .move-option:hover {
        background: #f8f9fa;
      }

      .move-option.selected {
        background: #cce5ff;
        border-color: #007bff;
      }

      .move-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 6px;
      }

      .move-number {
        font-weight: 600;
        color: #2c3e50;
        font-size: 14px;
      }

      .move-status {
        padding: 2px 6px;
        border-radius: 10px;
        font-size: 10px;
        font-weight: 600;
        text-transform: uppercase;
      }

      .status-accepted {
        background: #d4edda;
        color: #155724;
      }

      .move-claim {
        font-size: 14px;
        color: #2c3e50;
        margin-bottom: 4px;
        font-weight: 500;
      }

      .move-reason,
      .move-responds {
        font-size: 12px;
        color: #6c757d;
        margin-bottom: 2px;
      }

      .path-controls {
        display: flex;
        flex-direction: column;
        gap: 8px;
        align-self: center;
      }

      .path-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 8px 12px;
        background: #6c757d;
        color: white;
        border: none;
        border-radius: 4px;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;
        white-space: nowrap;
      }

      .path-btn:hover:not(:disabled) {
        background: #5a6268;
      }

      .path-btn:disabled {
        background: #adb5bd;
        cursor: not-allowed;
      }

      .path-move {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px;
        border-bottom: 1px solid #e9ecef;
      }

      .path-move:last-child {
        border-bottom: none;
      }

      .path-index {
        width: 24px;
        height: 24px;
        background: #007bff;
        color: white;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        font-weight: 600;
        flex-shrink: 0;
      }

      .path-move-content {
        flex: 1;
      }

      .path-move-header {
        margin-bottom: 4px;
      }

      .path-move-claim {
        font-size: 14px;
        color: #2c3e50;
      }

      .empty-path {
        padding: 40px 20px;
        text-align: center;
        color: #6c757d;
        font-style: italic;
      }

      .validation-results {
        background: #f0f8ff;
        padding: 20px;
        border-radius: 8px;
        border-left: 4px solid #007bff;
      }

      .validation-results h3 {
        margin: 0 0 20px 0;
        color: #2c3e50;
        font-size: 20px;
        font-weight: 600;
      }

      .result-summary {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
        gap: 16px;
        margin-bottom: 20px;
      }

      .result-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px;
        background: white;
        border-radius: 6px;
        border: 1px solid #dee2e6;
      }

      .result-label {
        font-weight: 600;
        color: #495057;
      }

      .result-value {
        font-weight: 600;
      }

      .result-value.valid {
        color: #28a745;
      }

      .result-value.invalid {
        color: #dc3545;
      }

      .validation-errors {
        margin-top: 20px;
      }

      .validation-errors h4 {
        margin: 0 0 12px 0;
        color: #dc3545;
        font-size: 16px;
        font-weight: 600;
      }

      .error-list {
        margin: 0;
        padding: 12px 12px 12px 32px;
        background: #f8d7da;
        border-radius: 6px;
        border: 1px solid #f5c6cb;
      }

      .error-list li {
        margin-bottom: 6px;
        color: #721c24;
      }

      .error-list li:last-child {
        margin-bottom: 0;
      }

      .constraint-check {
        margin-top: 20px;
      }

      .constraint-check h4 {
        margin: 0 0 12px 0;
        color: #495057;
        font-size: 16px;
        font-weight: 600;
      }

      .constraint-items {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .constraint-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px;
        background: white;
        border-radius: 6px;
        border: 1px solid #dee2e6;
      }

      .constraint-text {
        flex: 1;
        color: #495057;
        font-size: 14px;
      }

      .constraint-status {
        margin-left: 12px;
      }

      .status-indicator {
        padding: 4px 8px;
        border-radius: 12px;
        font-size: 12px;
        font-weight: 600;
      }

      .status-indicator.unknown {
        background: #fff3cd;
        color: #856404;
      }

      .validation-actions {
        background: #f8f9fa;
        padding: 20px;
        border-radius: 8px;
        border-left: 4px solid #6c757d;
      }

      .validation-actions h3 {
        margin: 0 0 20px 0;
        color: #2c3e50;
        font-size: 20px;
        font-weight: 600;
      }

      .action-buttons {
        display: flex;
        gap: 12px;
        margin-bottom: 20px;
        flex-wrap: wrap;
      }

      .action-btn {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 16px;
        border: none;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;
      }

      .approve-btn {
        background: #28a745;
        color: white;
      }

      .approve-btn:hover {
        background: #218838;
      }

      .reject-btn {
        background: #dc3545;
        color: white;
      }

      .reject-btn:hover {
        background: #c82333;
      }

      .review-btn {
        background: #17a2b8;
        color: white;
      }

      .review-btn:hover {
        background: #138496;
      }

      .export-btn {
        background: #6c757d;
        color: white;
      }

      .export-btn:hover {
        background: #5a6268;
      }

      .action-notes {
        margin-top: 20px;
      }

      .action-notes label {
        display: block;
        margin-bottom: 8px;
        color: #495057;
        font-weight: 600;
      }

      .notes-textarea {
        width: 100%;
        padding: 12px;
        border: 1px solid #ced4da;
        border-radius: 6px;
        font-size: 14px;
        font-family: inherit;
        resize: vertical;
      }

      .notes-textarea:focus {
        outline: none;
        border-color: #80bdff;
        box-shadow: 0 0 0 0.2rem rgba(0, 123, 255, 0.25);
      }

      .validation-status {
        padding: 12px 16px;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        margin-top: 20px;
      }

      .validation-status.success {
        background: #d4edda;
        color: #155724;
      }

      .validation-status.error {
        background: #f8d7da;
        color: #721c24;
      }

      .validation-status.warning {
        background: #fff3cd;
        color: #856404;
      }

      .validation-status.info {
        background: #d1ecf1;
        color: #0c5460;
      }

      .access-denied {
        display: flex;
        justify-content: center;
        align-items: center;
        min-height: 400px;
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
        .solution-validation-panel {
          margin: 10px;
          padding: 16px;
        }

        .validation-header {
          flex-direction: column;
          align-items: flex-start;
          gap: 16px;
        }

        .puzzle-info {
          flex-direction: column;
          align-items: flex-start;
          gap: 8px;
        }

        .moves-selection {
          grid-template-columns: 1fr;
          gap: 16px;
        }

        .path-controls {
          flex-direction: row;
          justify-content: center;
        }

        .result-summary {
          grid-template-columns: 1fr;
        }

        .action-buttons {
          flex-direction: column;
        }

        .action-btn {
          justify-content: center;
        }
      }
    `;

    // Remove existing styles for this component
    const existingStyle = document.querySelector('style[data-component="solution-validation"]');
    if (existingStyle) {
      existingStyle.remove();
    }

    style.setAttribute('data-component', 'solution-validation');
    document.head.appendChild(style);
  }

  public updatePuzzle(puzzle: Puzzle): void {
    this.puzzle = puzzle;
    this.render();
  }
}
