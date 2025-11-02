/**
 * Puzzle Management Interface Component
 * Comprehensive interface for moderators to manage puzzles
 * Includes configuration, status management, and overview tools
 */

import { PuzzleConfigurationInterface } from './PuzzleConfigurationInterface.js';
import { ModeratorAccess, getModeratorAccess } from '../utils/ModeratorAccess.js';
import { Puzzle, PuzzleStatus } from '../../../shared/types/models.js';
import { GetPuzzleResponse, UpdatePuzzleConfigResponse } from '../../../shared/types/api.js';
import { API_ENDPOINTS } from '../../../shared/constants.js';

export interface PuzzleManagementOptions {
  showConfiguration: boolean;
  showStatusControls: boolean;
  showOverview: boolean;
}

export class PuzzleManagementInterface {
  private container: HTMLElement;
  private puzzle: Puzzle;
  private moderatorAccess: ModeratorAccess;
  private configInterface: PuzzleConfigurationInterface | null = null;
  private options: PuzzleManagementOptions;
  private onPuzzleUpdate?: (puzzle: Puzzle) => void;

  constructor(
    container: HTMLElement,
    puzzle: Puzzle,
    options: Partial<PuzzleManagementOptions> = {},
    onPuzzleUpdate?: (puzzle: Puzzle) => void
  ) {
    this.container = container;
    this.puzzle = puzzle;
    this.moderatorAccess = getModeratorAccess();
    this.onPuzzleUpdate = onPuzzleUpdate;

    this.options = {
      showConfiguration: true,
      showStatusControls: true,
      showOverview: true,
      ...options,
    };

    this.initialize();
  }

  private async initialize(): Promise<void> {
    await this.moderatorAccess.initialize();
    this.render();
  }

  private render(): void {
    this.container.innerHTML = '';

    if (!this.moderatorAccess.isModerator()) {
      this.renderAccessDenied();
      return;
    }

    const managementPanel = document.createElement('div');
    managementPanel.className = 'puzzle-management-panel';

    managementPanel.innerHTML = `
      <div class="management-header">
        <h2>Puzzle Management</h2>
        <div class="puzzle-info">
          <span class="puzzle-id">ID: ${this.puzzle.id}</span>
          <span class="puzzle-status status-${this.puzzle.status}">${this.puzzle.status.toUpperCase()}</span>
        </div>
      </div>

      <div class="management-tabs">
        ${this.renderTabs()}
      </div>

      <div class="management-content">
        ${this.options.showOverview ? this.renderOverviewTab() : ''}
        ${this.options.showConfiguration ? this.renderConfigurationTab() : ''}
        ${this.options.showStatusControls ? this.renderStatusControlsTab() : ''}
      </div>
    `;

    this.container.appendChild(managementPanel);
    this.attachEventListeners();
    this.applyStyles();

    // Initialize configuration interface if needed
    if (this.options.showConfiguration) {
      this.initializeConfigurationInterface();
    }
  }

  private renderAccessDenied(): void {
    const accessDenied = document.createElement('div');
    accessDenied.className = 'access-denied';
    accessDenied.innerHTML = `
      <div class="access-denied-content">
        <h3>Moderator Access Required</h3>
        <p>This puzzle management interface is only available to moderators.</p>
        <div class="access-denied-icon">🔐</div>
      </div>
    `;
    this.container.appendChild(accessDenied);
  }

  private renderTabs(): string {
    const tabs = [];

    if (this.options.showOverview) {
      tabs.push('<button class="tab-btn active" data-tab="overview">Overview</button>');
    }

    if (this.options.showConfiguration) {
      tabs.push('<button class="tab-btn" data-tab="configuration">Configuration</button>');
    }

    if (this.options.showStatusControls) {
      tabs.push('<button class="tab-btn" data-tab="status">Status & Controls</button>');
    }

    return tabs.join('');
  }

  private renderOverviewTab(): string {
    const createdDate = new Date(this.puzzle.createdAt).toLocaleDateString();
    const solvedDate = this.puzzle.solvedAt
      ? new Date(this.puzzle.solvedAt).toLocaleDateString()
      : 'Not solved';

    return `
      <div class="tab-content active" data-tab="overview">
        <div class="overview-section">
          <h3>Puzzle Overview</h3>
          
          <div class="overview-grid">
            <div class="overview-card">
              <h4>Basic Information</h4>
              <div class="info-row">
                <span class="label">Created:</span>
                <span class="value">${createdDate}</span>
              </div>
              <div class="info-row">
                <span class="label">Status:</span>
                <span class="value status-${this.puzzle.status}">${this.puzzle.status}</span>
              </div>
              <div class="info-row">
                <span class="label">Solved:</span>
                <span class="value">${solvedDate}</span>
              </div>
            </div>

            <div class="overview-card">
              <h4>Configuration</h4>
              <div class="info-row">
                <span class="label">Upvote Threshold:</span>
                <span class="value">${this.puzzle.config.upvoteThreshold}</span>
              </div>
              <div class="info-row">
                <span class="label">Time Window:</span>
                <span class="value">${this.puzzle.config.timeWindow} hours</span>
              </div>
              <div class="info-row">
                <span class="label">Branching:</span>
                <span class="value">${this.puzzle.config.allowBranching ? 'Enabled' : 'Disabled'}</span>
              </div>
            </div>

            <div class="overview-card">
              <h4>Puzzle Content</h4>
              <div class="content-preview">
                <div class="story-preview">
                  <strong>Story:</strong>
                  <p>${this.puzzle.seed.story.substring(0, 150)}${this.puzzle.seed.story.length > 150 ? '...' : ''}</p>
                </div>
                <div class="constraints-preview">
                  <strong>Constraints:</strong>
                  <ul>
                    ${this.puzzle.seed.constraints
                      .slice(0, 3)
                      .map((c) => `<li>${c}</li>`)
                      .join('')}
                    ${this.puzzle.seed.constraints.length > 3 ? `<li>... and ${this.puzzle.seed.constraints.length - 3} more</li>` : ''}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          <div class="quick-actions">
            <h4>Quick Actions</h4>
            <div class="action-buttons">
              <button class="action-btn view-puzzle" data-action="view">
                <span class="btn-icon">👁️</span>
                View Puzzle
              </button>
              <button class="action-btn refresh-data" data-action="refresh">
                <span class="btn-icon">🔄</span>
                Refresh Data
              </button>
              <button class="action-btn export-data" data-action="export">
                <span class="btn-icon">📊</span>
                Export Data
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private renderConfigurationTab(): string {
    return `
      <div class="tab-content" data-tab="configuration">
        <div id="configurationContainer"></div>
      </div>
    `;
  }

  private renderStatusControlsTab(): string {
    const canChangeStatus = this.moderatorAccess.canManagePuzzles();

    return `
      <div class="tab-content" data-tab="status">
        <div class="status-controls-section">
          <h3>Puzzle Status Controls</h3>
          
          <div class="current-status">
            <h4>Current Status</h4>
            <div class="status-display">
              <span class="status-badge status-${this.puzzle.status}">${this.puzzle.status.toUpperCase()}</span>
              <span class="status-description">${this.getStatusDescription(this.puzzle.status)}</span>
            </div>
          </div>

          ${canChangeStatus ? this.renderStatusChangeControls() : this.renderStatusChangeRestricted()}
          
          <div class="danger-zone">
            <h4>Danger Zone</h4>
            <p class="danger-warning">These actions cannot be undone. Use with caution.</p>
            
            <div class="danger-actions">
              <button class="danger-btn" data-action="abandon" ${!canChangeStatus ? 'disabled' : ''}>
                <span class="btn-icon">⚠️</span>
                Abandon Puzzle
              </button>
              <button class="danger-btn" data-action="reset" ${!canChangeStatus ? 'disabled' : ''}>
                <span class="btn-icon">🔄</span>
                Reset Puzzle State
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private renderStatusChangeControls(): string {
    const statuses: PuzzleStatus[] = ['active', 'solved', 'abandoned'];
    const currentStatus = this.puzzle.status;

    return `
      <div class="status-change-controls">
        <h4>Change Status</h4>
        <div class="status-options">
          ${statuses
            .map(
              (status) => `
            <label class="status-option ${status === currentStatus ? 'current' : ''}">
              <input 
                type="radio" 
                name="puzzleStatus" 
                value="${status}"
                ${status === currentStatus ? 'checked' : ''}
              />
              <span class="status-label">
                <span class="status-name">${status.toUpperCase()}</span>
                <span class="status-desc">${this.getStatusDescription(status)}</span>
              </span>
            </label>
          `
            )
            .join('')}
        </div>
        
        <div class="status-change-actions">
          <button class="update-status-btn" id="updateStatusBtn">
            Update Status
          </button>
          <div class="status-change-note">
            <strong>Note:</strong> Changing status will affect puzzle visibility and player interactions.
          </div>
        </div>
      </div>
    `;
  }

  private renderStatusChangeRestricted(): string {
    return `
      <div class="status-change-restricted">
        <h4>Status Changes</h4>
        <div class="restriction-notice">
          <span class="restriction-icon">🔒</span>
          <div class="restriction-text">
            <strong>Access Restricted</strong>
            <p>You don't have permission to change puzzle status. Contact an administrator for access.</p>
          </div>
        </div>
      </div>
    `;
  }

  private getStatusDescription(status: PuzzleStatus): string {
    switch (status) {
      case 'active':
        return 'Puzzle is active and accepting moves';
      case 'solved':
        return 'Puzzle has been completed successfully';
      case 'abandoned':
        return 'Puzzle has been abandoned and is no longer active';
      default:
        return 'Unknown status';
    }
  }

  private attachEventListeners(): void {
    // Tab switching
    this.container.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        const tabName = target.dataset.tab;
        if (tabName) {
          this.switchTab(tabName);
        }
      });
    });

    // Quick actions
    this.container.querySelectorAll('.action-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        const action =
          target.dataset.action || target.closest('[data-action]')?.getAttribute('data-action');
        if (action) {
          this.handleQuickAction(action);
        }
      });
    });

    // Status update
    const updateStatusBtn = this.container.querySelector('#updateStatusBtn');
    updateStatusBtn?.addEventListener('click', () => {
      this.handleStatusUpdate();
    });

    // Danger zone actions
    this.container.querySelectorAll('.danger-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        const action =
          target.dataset.action || target.closest('[data-action]')?.getAttribute('data-action');
        if (action) {
          this.handleDangerAction(action);
        }
      });
    });
  }

  private switchTab(tabName: string): void {
    // Update tab buttons
    this.container.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    // Update tab content
    this.container.querySelectorAll('.tab-content').forEach((content) => {
      content.classList.toggle('active', content.dataset.tab === tabName);
    });

    // Initialize configuration interface when switching to config tab
    if (tabName === 'configuration' && !this.configInterface) {
      this.initializeConfigurationInterface();
    }
  }

  private initializeConfigurationInterface(): void {
    const configContainer = this.container.querySelector('#configurationContainer') as HTMLElement;
    if (configContainer && !this.configInterface) {
      this.configInterface = new PuzzleConfigurationInterface(
        configContainer,
        this.puzzle,
        this.moderatorAccess.canConfigurePuzzles(),
        (updatedPuzzle) => {
          this.puzzle = updatedPuzzle;
          this.onPuzzleUpdate?.(updatedPuzzle);
          // Refresh overview tab if it's visible
          this.refreshOverview();
        }
      );
    }
  }

  private async handleQuickAction(action: string): Promise<void> {
    switch (action) {
      case 'view':
        // Navigate to puzzle view (would be implemented based on app routing)
        console.log('Navigate to puzzle view:', this.puzzle.id);
        break;

      case 'refresh':
        await this.refreshPuzzleData();
        break;

      case 'export':
        this.exportPuzzleData();
        break;
    }
  }

  private async handleStatusUpdate(): Promise<void> {
    const selectedStatus = this.container.querySelector(
      'input[name="puzzleStatus"]:checked'
    ) as HTMLInputElement;
    if (!selectedStatus || selectedStatus.value === this.puzzle.status) {
      return;
    }

    const newStatus = selectedStatus.value as PuzzleStatus;

    try {
      // In a real implementation, this would call an API to update puzzle status
      console.log(`Updating puzzle ${this.puzzle.id} status to ${newStatus}`);

      // Mock update for now
      this.puzzle.status = newStatus;
      if (newStatus === 'solved') {
        this.puzzle.solvedAt = new Date();
      }

      this.onPuzzleUpdate?.(this.puzzle);
      this.refreshOverview();

      // Show success message
      this.showStatusMessage(`Puzzle status updated to ${newStatus}`, 'success');
    } catch (error) {
      console.error('Failed to update puzzle status:', error);
      this.showStatusMessage('Failed to update puzzle status', 'error');
    }
  }

  private async handleDangerAction(action: string): Promise<void> {
    const confirmMessage =
      action === 'abandon'
        ? 'Are you sure you want to abandon this puzzle? This action cannot be undone.'
        : 'Are you sure you want to reset this puzzle? All progress will be lost.';

    if (!confirm(confirmMessage)) {
      return;
    }

    try {
      switch (action) {
        case 'abandon':
          this.puzzle.status = 'abandoned';
          this.onPuzzleUpdate?.(this.puzzle);
          this.showStatusMessage('Puzzle has been abandoned', 'warning');
          break;

        case 'reset':
          // In a real implementation, this would call an API to reset puzzle state
          console.log('Resetting puzzle state:', this.puzzle.id);
          this.showStatusMessage('Puzzle state has been reset', 'info');
          break;
      }

      this.refreshOverview();
    } catch (error) {
      console.error(`Failed to ${action} puzzle:`, error);
      this.showStatusMessage(`Failed to ${action} puzzle`, 'error');
    }
  }

  private async refreshPuzzleData(): Promise<void> {
    try {
      const response = await fetch(API_ENDPOINTS.GET_PUZZLE.replace(':id', this.puzzle.id));
      const result: GetPuzzleResponse = await response.json();

      if (result.status === 'success' && result.data) {
        this.puzzle = result.data;
        this.onPuzzleUpdate?.(this.puzzle);
        this.render(); // Re-render with fresh data
        this.showStatusMessage('Puzzle data refreshed', 'success');
      } else {
        throw new Error(result.error?.message || 'Failed to refresh data');
      }
    } catch (error) {
      console.error('Failed to refresh puzzle data:', error);
      this.showStatusMessage('Failed to refresh puzzle data', 'error');
    }
  }

  private exportPuzzleData(): void {
    const exportData = {
      puzzle: this.puzzle,
      exportedAt: new Date().toISOString(),
      exportedBy: this.moderatorAccess.getUserContext()?.username || 'Unknown',
    };

    const dataStr = JSON.stringify(exportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `puzzle-${this.puzzle.id}-export.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    this.showStatusMessage('Puzzle data exported successfully', 'success');
  }

  private refreshOverview(): void {
    const overviewTab = this.container.querySelector('[data-tab="overview"]');
    if (overviewTab) {
      overviewTab.innerHTML = this.renderOverviewTab()
        .replace('<div class="tab-content active" data-tab="overview">', '')
        .replace('</div>', '');
    }
  }

  private showStatusMessage(message: string, type: 'success' | 'error' | 'warning' | 'info'): void {
    // Create or update status message element
    let statusElement = this.container.querySelector('.management-status') as HTMLElement;
    if (!statusElement) {
      statusElement = document.createElement('div');
      statusElement.className = 'management-status';
      this.container.querySelector('.management-header')?.appendChild(statusElement);
    }

    statusElement.textContent = message;
    statusElement.className = `management-status ${type}`;
    statusElement.style.display = 'block';

    // Auto-hide after 5 seconds
    setTimeout(() => {
      statusElement.style.display = 'none';
    }, 5000);
  }

  private applyStyles(): void {
    const style = document.createElement('style');
    style.textContent = `
      .puzzle-management-panel {
        max-width: 1200px;
        margin: 0 auto;
        padding: 20px;
        background: #ffffff;
        border-radius: 12px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }

      .management-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 30px;
        padding-bottom: 20px;
        border-bottom: 2px solid #ecf0f1;
      }

      .management-header h2 {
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

      .puzzle-status,
      .status-badge {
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

      .management-tabs {
        display: flex;
        gap: 4px;
        margin-bottom: 30px;
        border-bottom: 1px solid #dee2e6;
      }

      .tab-btn {
        padding: 12px 24px;
        background: none;
        border: none;
        color: #6c757d;
        font-size: 16px;
        font-weight: 500;
        cursor: pointer;
        border-bottom: 3px solid transparent;
        transition: all 0.2s;
      }

      .tab-btn:hover {
        color: #495057;
        background: #f8f9fa;
      }

      .tab-btn.active {
        color: #3498db;
        border-bottom-color: #3498db;
      }

      .tab-content {
        display: none;
      }

      .tab-content.active {
        display: block;
      }

      .overview-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 20px;
        margin-bottom: 30px;
      }

      .overview-card {
        padding: 20px;
        background: #f8f9fa;
        border-radius: 8px;
        border-left: 4px solid #3498db;
      }

      .overview-card h4 {
        margin: 0 0 16px 0;
        color: #2c3e50;
        font-size: 18px;
        font-weight: 600;
      }

      .info-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px;
        padding: 8px 0;
        border-bottom: 1px solid #e9ecef;
      }

      .info-row:last-child {
        border-bottom: none;
        margin-bottom: 0;
      }

      .info-row .label {
        color: #6c757d;
        font-weight: 500;
      }

      .info-row .value {
        color: #2c3e50;
        font-weight: 600;
      }

      .content-preview {
        font-size: 14px;
      }

      .story-preview p {
        margin: 8px 0;
        color: #495057;
        line-height: 1.4;
      }

      .constraints-preview ul {
        margin: 8px 0;
        padding-left: 20px;
      }

      .constraints-preview li {
        color: #495057;
        margin-bottom: 4px;
      }

      .quick-actions {
        margin-top: 30px;
      }

      .quick-actions h4 {
        margin: 0 0 16px 0;
        color: #2c3e50;
        font-size: 18px;
        font-weight: 600;
      }

      .action-buttons {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
      }

      .action-btn {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 16px;
        background: #3498db;
        color: white;
        border: none;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s;
      }

      .action-btn:hover {
        background: #2980b9;
      }

      .btn-icon {
        font-size: 16px;
      }

      .status-controls-section {
        max-width: 600px;
      }

      .current-status {
        margin-bottom: 30px;
      }

      .current-status h4 {
        margin: 0 0 12px 0;
        color: #2c3e50;
        font-size: 18px;
        font-weight: 600;
      }

      .status-display {
        display: flex;
        align-items: center;
        gap: 12px;
      }

      .status-description {
        color: #6c757d;
        font-size: 14px;
      }

      .status-change-controls {
        margin-bottom: 40px;
      }

      .status-change-controls h4 {
        margin: 0 0 16px 0;
        color: #2c3e50;
        font-size: 18px;
        font-weight: 600;
      }

      .status-options {
        display: flex;
        flex-direction: column;
        gap: 12px;
        margin-bottom: 20px;
      }

      .status-option {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 16px;
        background: #f8f9fa;
        border: 2px solid #e9ecef;
        border-radius: 8px;
        cursor: pointer;
        transition: all 0.2s;
      }

      .status-option:hover {
        border-color: #3498db;
      }

      .status-option.current {
        border-color: #27ae60;
        background: #d4edda;
      }

      .status-option input[type="radio"] {
        margin: 0;
      }

      .status-label {
        flex: 1;
      }

      .status-name {
        display: block;
        font-weight: 600;
        color: #2c3e50;
        margin-bottom: 4px;
      }

      .status-desc {
        display: block;
        font-size: 14px;
        color: #6c757d;
      }

      .update-status-btn {
        padding: 12px 24px;
        background: #27ae60;
        color: white;
        border: none;
        border-radius: 6px;
        font-size: 16px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s;
      }

      .update-status-btn:hover {
        background: #229954;
      }

      .status-change-note {
        margin-top: 12px;
        padding: 12px;
        background: #fff3cd;
        border: 1px solid #ffeaa7;
        border-radius: 6px;
        color: #856404;
        font-size: 14px;
      }

      .status-change-restricted {
        margin-bottom: 40px;
      }

      .restriction-notice {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 20px;
        background: #f8f9fa;
        border: 2px solid #e9ecef;
        border-radius: 8px;
      }

      .restriction-icon {
        font-size: 24px;
        opacity: 0.7;
      }

      .restriction-text strong {
        display: block;
        color: #2c3e50;
        margin-bottom: 4px;
      }

      .restriction-text p {
        margin: 0;
        color: #6c757d;
        font-size: 14px;
      }

      .danger-zone {
        padding: 20px;
        background: #fff5f5;
        border: 2px solid #fed7d7;
        border-radius: 8px;
      }

      .danger-zone h4 {
        margin: 0 0 8px 0;
        color: #c53030;
        font-size: 18px;
        font-weight: 600;
      }

      .danger-warning {
        margin: 0 0 20px 0;
        color: #744210;
        font-size: 14px;
      }

      .danger-actions {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
      }

      .danger-btn {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 16px;
        background: #e53e3e;
        color: white;
        border: none;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s;
      }

      .danger-btn:hover:not(:disabled) {
        background: #c53030;
      }

      .danger-btn:disabled {
        background: #a0aec0;
        cursor: not-allowed;
      }

      .management-status {
        padding: 8px 16px;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        display: none;
      }

      .management-status.success {
        background: #d4edda;
        color: #155724;
      }

      .management-status.error {
        background: #f8d7da;
        color: #721c24;
      }

      .management-status.warning {
        background: #fff3cd;
        color: #856404;
      }

      .management-status.info {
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
        .puzzle-management-panel {
          margin: 10px;
          padding: 16px;
        }

        .management-header {
          flex-direction: column;
          align-items: flex-start;
          gap: 16px;
        }

        .puzzle-info {
          flex-direction: column;
          align-items: flex-start;
          gap: 8px;
        }

        .management-tabs {
          flex-wrap: wrap;
        }

        .tab-btn {
          flex: 1;
          min-width: 120px;
        }

        .overview-grid {
          grid-template-columns: 1fr;
        }

        .action-buttons {
          justify-content: center;
        }

        .action-btn {
          flex: 1;
          justify-content: center;
        }
      }
    `;

    // Remove existing styles for this component
    const existingStyle = document.querySelector('style[data-component="puzzle-management"]');
    if (existingStyle) {
      existingStyle.remove();
    }

    style.setAttribute('data-component', 'puzzle-management');
    document.head.appendChild(style);
  }

  public updatePuzzle(puzzle: Puzzle): void {
    this.puzzle = puzzle;
    this.render();
  }

  public destroy(): void {
    // Clean up event listeners and resources
    this.container.innerHTML = '';
    this.configInterface = null;
  }
}id {
    this.puzzle = puzzle;
    if (this.configInterface) {
      this.configInterface.updatePuzzle(puzzle);
    }
    this.refreshOverview();
  }

  public destroy(): void {
    if (this.configInterface) {
      this.configInterface.destroy();
      this.configInterface = null;
    }

    this.container.innerHTML = '';

    // Remove component styles
    const style = document.querySelector('style[data-component="puzzle-management"]');
    if (style) {
      style.remove();
    }
  }
}
