/**
 * Puzzle Management Hub Component
 * Central hub that integrates all puzzle management tools
 * Provides navigation between different management interfaces
 */

import { PuzzleListInterface } from './PuzzleListInterface.js';
import { PuzzleManagementInterface } from './PuzzleManagementInterface.js';
import { SolutionValidationInterface } from './SolutionValidationInterface.js';
import { ModeratorAccess, getModeratorAccess } from '../utils/ModeratorAccess.js';
import { Puzzle } from '../../../shared/types/models.js';

export type ManagementView = 'list' | 'manage' | 'validate';

export interface PuzzleManagementHubOptions {
  defaultView: ManagementView;
  showNavigation: boolean;
}

export class PuzzleManagementHub {
  private container: HTMLElement;
  private moderatorAccess: ModeratorAccess;
  private options: PuzzleManagementHubOptions;
  private currentView: ManagementView = 'list';
  private currentPuzzle: Puzzle | null = null;

  // Component instances
  private listInterface: PuzzleListInterface | null = null;
  private managementInterface: PuzzleManagementInterface | null = null;
  private validationInterface: SolutionValidationInterface | null = null;

  constructor(container: HTMLElement, options: Partial<PuzzleManagementHubOptions> = {}) {
    this.container = container;
    this.moderatorAccess = getModeratorAccess();

    this.options = {
      defaultView: 'list',
      showNavigation: true,
      ...options,
    };

    this.currentView = this.options.defaultView;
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

    const hubPanel = document.createElement('div');
    hubPanel.className = 'puzzle-management-hub';

    hubPanel.innerHTML = `
      <div class="hub-header">
        <h1>Puzzle Management Hub</h1>
        <div class="user-info">
          <span class="username">${this.moderatorAccess.getUserContext()?.username || 'Moderator'}</span>
          <span class="role">Moderator</span>
        </div>
      </div>

      ${this.options.showNavigation ? this.renderNavigation() : ''}
      
      <div class="hub-content" id="hubContent">
        <!-- Content will be loaded here -->
      </div>
    `;

    this.container.appendChild(hubPanel);
    this.attachEventListeners();
    this.applyStyles();
    this.loadCurrentView();
  }

  private renderAccessDenied(): void {
    const accessDenied = document.createElement('div');
    accessDenied.className = 'access-denied';
    accessDenied.innerHTML = `
      <div class="access-denied-content">
        <h2>Moderator Access Required</h2>
        <p>The puzzle management hub is only available to moderators.</p>
        <div class="access-denied-icon">🔐</div>
      </div>
    `;
    this.container.appendChild(accessDenied);
  }

  private renderNavigation(): string {
    return `
      <nav class="hub-navigation">
        <button class="nav-btn ${this.currentView === 'list' ? 'active' : ''}" data-view="list">
          <span class="nav-icon">📋</span>
          <span class="nav-label">Puzzle List</span>
        </button>
        
        <button class="nav-btn ${this.currentView === 'manage' ? 'active' : ''}" data-view="manage" ${!this.currentPuzzle ? 'disabled' : ''}>
          <span class="nav-icon">⚙️</span>
          <span class="nav-label">Manage Puzzle</span>
        </button>
        
        <button class="nav-btn ${this.currentView === 'validate' ? 'active' : ''}" data-view="validate" ${!this.currentPuzzle ? 'disabled' : ''}>
          <span class="nav-icon">✅</span>
          <span class="nav-label">Validate Solution</span>
        </button>
      </nav>
    `;
  }

  private attachEventListeners(): void {
    if (this.options.showNavigation) {
      this.container.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        const navBtn = target.closest('[data-view]') as HTMLElement;

        if (navBtn && !navBtn.hasAttribute('disabled')) {
          const view = navBtn.dataset.view as ManagementView;
          if (view) {
            this.switchView(view);
          }
        }
      });
    }
  }

  private async loadCurrentView(): Promise<void> {
    const contentContainer = this.container.querySelector('#hubContent') as HTMLElement;
    if (!contentContainer) return;

    // Clear existing content
    contentContainer.innerHTML = '';
    this.destroyCurrentInterfaces();

    switch (this.currentView) {
      case 'list':
        await this.loadListView(contentContainer);
        break;
      case 'manage':
        await this.loadManagementView(contentContainer);
        break;
      case 'validate':
        await this.loadValidationView(contentContainer);
        break;
    }
  }

  private async loadListView(container: HTMLElement): Promise<void> {
    this.listInterface = new PuzzleListInterface(
      container,
      {
        showFilters: true,
        showActions: true,
        itemsPerPage: 20,
      },
      (puzzle: Puzzle) => {
        this.selectPuzzle(puzzle);
      }
    );
  }

  private async loadManagementView(container: HTMLElement): Promise<void> {
    if (!this.currentPuzzle) {
      container.innerHTML = `
        <div class="no-puzzle-selected">
          <div class="no-puzzle-icon">🧩</div>
          <h3>No Puzzle Selected</h3>
          <p>Please select a puzzle from the list to manage it.</p>
          <button class="select-puzzle-btn" onclick="this.closest('.puzzle-management-hub').querySelector('[data-view=\"list\"]').click()">
            Go to Puzzle List
          </button>
        </div>
      `;
      return;
    }

    this.managementInterface = new PuzzleManagementInterface(
      container,
      this.currentPuzzle,
      {
        showConfiguration: true,
        showStatusControls: true,
        showOverview: true,
      },
      (updatedPuzzle: Puzzle) => {
        this.currentPuzzle = updatedPuzzle;
        this.updateNavigation();
      }
    );
  }

  private async loadValidationView(container: HTMLElement): Promise<void> {
    if (!this.currentPuzzle) {
      container.innerHTML = `
        <div class="no-puzzle-selected">
          <div class="no-puzzle-icon">✅</div>
          <h3>No Puzzle Selected</h3>
          <p>Please select a puzzle from the list to validate solutions.</p>
          <button class="select-puzzle-btn" onclick="this.closest('.puzzle-management-hub').querySelector('[data-view=\"list\"]').click()">
            Go to Puzzle List
          </button>
        </div>
      `;
      return;
    }

    if (!this.moderatorAccess.canValidateSolutions()) {
      container.innerHTML = `
        <div class="permission-denied">
          <div class="permission-icon">🚫</div>
          <h3>Permission Required</h3>
          <p>You don't have permission to validate solutions. Contact an administrator for access.</p>
        </div>
      `;
      return;
    }

    this.validationInterface = new SolutionValidationInterface(
      container,
      this.currentPuzzle,
      {
        showSolutionPath: true,
        showConstraintCheck: true,
        allowQuickApproval: true,
      },
      (isValid: boolean, puzzle: Puzzle) => {
        this.currentPuzzle = puzzle;
        this.updateNavigation();

        if (isValid) {
          // Show success message and optionally switch to management view
          this.showNotification('Solution validated and puzzle marked as solved!', 'success');
        }
      }
    );
  }

  private switchView(view: ManagementView): void {
    if (view === this.currentView) return;

    // Check if puzzle is required for the view
    if ((view === 'manage' || view === 'validate') && !this.currentPuzzle) {
      this.showNotification('Please select a puzzle first', 'warning');
      return;
    }

    this.currentView = view;
    this.updateNavigation();
    this.loadCurrentView();
  }

  private selectPuzzle(puzzle: Puzzle): void {
    this.currentPuzzle = puzzle;
    this.updateNavigation();

    // Auto-switch to management view when a puzzle is selected
    if (this.currentView === 'list') {
      this.switchView('manage');
    }
  }

  private updateNavigation(): void {
    if (!this.options.showNavigation) return;

    const navButtons = this.container.querySelectorAll('.nav-btn');
    navButtons.forEach((btn) => {
      const element = btn as HTMLElement;
      const view = element.dataset.view;

      // Update active state
      element.classList.toggle('active', view === this.currentView);

      // Update disabled state
      if (view === 'manage' || view === 'validate') {
        if (this.currentPuzzle) {
          element.removeAttribute('disabled');
        } else {
          element.setAttribute('disabled', '');
        }
      }
    });
  }

  private destroyCurrentInterfaces(): void {
    if (this.listInterface) {
      // PuzzleListInterface doesn't have a destroy method, but we can clear its container
      this.listInterface = null;
    }

    if (this.managementInterface) {
      this.managementInterface.destroy();
      this.managementInterface = null;
    }

    if (this.validationInterface) {
      // SolutionValidationInterface doesn't have a destroy method, but we can clear its container
      this.validationInterface = null;
    }
  }

  private showNotification(message: string, type: 'success' | 'error' | 'warning' | 'info'): void {
    // Create or update notification element
    let notification = this.container.querySelector('.hub-notification') as HTMLElement;
    if (!notification) {
      notification = document.createElement('div');
      notification.className = 'hub-notification';
      this.container.querySelector('.hub-header')?.appendChild(notification);
    }

    notification.textContent = message;
    notification.className = `hub-notification ${type}`;
    notification.style.display = 'block';

    // Auto-hide after 5 seconds
    setTimeout(() => {
      notification.style.display = 'none';
    }, 5000);
  }

  private applyStyles(): void {
    const style = document.createElement('style');
    style.textContent = `
      .puzzle-management-hub {
        max-width: 1400px;
        margin: 0 auto;
        padding: 20px;
        background: #ffffff;
        border-radius: 12px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        min-height: 600px;
      }

      .hub-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 30px;
        padding-bottom: 20px;
        border-bottom: 2px solid #ecf0f1;
        position: relative;
      }

      .hub-header h1 {
        margin: 0;
        color: #2c3e50;
        font-size: 32px;
        font-weight: 700;
      }

      .user-info {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 4px;
      }

      .username {
        font-size: 16px;
        font-weight: 600;
        color: #2c3e50;
      }

      .role {
        font-size: 12px;
        color: #7f8c8d;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .hub-navigation {
        display: flex;
        gap: 4px;
        margin-bottom: 30px;
        background: #f8f9fa;
        padding: 8px;
        border-radius: 8px;
      }

      .nav-btn {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 12px 20px;
        background: transparent;
        border: none;
        border-radius: 6px;
        color: #6c757d;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;
        flex: 1;
        justify-content: center;
      }

      .nav-btn:hover:not(:disabled) {
        background: #e9ecef;
        color: #495057;
      }

      .nav-btn.active {
        background: #3498db;
        color: white;
      }

      .nav-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }

      .nav-icon {
        font-size: 16px;
      }

      .nav-label {
        font-weight: 600;
      }

      .hub-content {
        min-height: 500px;
      }

      .no-puzzle-selected,
      .permission-denied {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 80px 20px;
        text-align: center;
        background: #f8f9fa;
        border-radius: 8px;
        border: 2px dashed #dee2e6;
      }

      .no-puzzle-icon,
      .permission-icon {
        font-size: 64px;
        margin-bottom: 20px;
        opacity: 0.5;
      }

      .no-puzzle-selected h3,
      .permission-denied h3 {
        margin: 0 0 12px 0;
        color: #6c757d;
        font-size: 24px;
        font-weight: 600;
      }

      .no-puzzle-selected p,
      .permission-denied p {
        margin: 0 0 24px 0;
        color: #6c757d;
        font-size: 16px;
        max-width: 400px;
      }

      .select-puzzle-btn {
        padding: 12px 24px;
        background: #3498db;
        color: white;
        border: none;
        border-radius: 6px;
        font-size: 16px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s;
      }

      .select-puzzle-btn:hover {
        background: #2980b9;
      }

      .hub-notification {
        position: absolute;
        top: 100%;
        right: 0;
        padding: 12px 16px;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        margin-top: 10px;
        z-index: 1000;
        display: none;
        min-width: 250px;
        text-align: center;
      }

      .hub-notification.success {
        background: #d4edda;
        color: #155724;
        border: 1px solid #c3e6cb;
      }

      .hub-notification.error {
        background: #f8d7da;
        color: #721c24;
        border: 1px solid #f5c6cb;
      }

      .hub-notification.warning {
        background: #fff3cd;
        color: #856404;
        border: 1px solid #ffeaa7;
      }

      .hub-notification.info {
        background: #d1ecf1;
        color: #0c5460;
        border: 1px solid #bee5eb;
      }

      .access-denied {
        display: flex;
        justify-content: center;
        align-items: center;
        min-height: 500px;
        text-align: center;
      }

      .access-denied-content {
        padding: 60px;
        background: #f8f9fa;
        border-radius: 12px;
        border: 2px solid #e9ecef;
      }

      .access-denied-content h2 {
        margin: 0 0 16px 0;
        color: #6c757d;
        font-size: 28px;
      }

      .access-denied-content p {
        margin: 0 0 20px 0;
        color: #6c757d;
        font-size: 18px;
      }

      .access-denied-icon {
        font-size: 64px;
        opacity: 0.5;
      }

      @media (max-width: 768px) {
        .puzzle-management-hub {
          margin: 10px;
          padding: 16px;
        }

        .hub-header {
          flex-direction: column;
          align-items: flex-start;
          gap: 16px;
        }

        .hub-header h1 {
          font-size: 24px;
        }

        .user-info {
          align-items: flex-start;
        }

        .hub-navigation {
          flex-direction: column;
        }

        .nav-btn {
          justify-content: flex-start;
        }

        .no-puzzle-selected,
        .permission-denied {
          padding: 40px 20px;
        }

        .no-puzzle-icon,
        .permission-icon {
          font-size: 48px;
        }

        .hub-notification {
          position: static;
          margin-top: 16px;
          margin-bottom: 16px;
        }
      }
    `;

    // Remove existing styles for this component
    const existingStyle = document.querySelector('style[data-component="puzzle-management-hub"]');
    if (existingStyle) {
      existingStyle.remove();
    }

    style.setAttribute('data-component', 'puzzle-management-hub');
    document.head.appendChild(style);
  }

  // Public methods
  public switchToView(view: ManagementView): void {
    this.switchView(view);
  }

  public selectPuzzleById(puzzleId: string): void {
    // This would typically fetch the puzzle by ID
    console.log('Selecting puzzle by ID:', puzzleId);
  }

  public getCurrentPuzzle(): Puzzle | null {
    return this.currentPuzzle;
  }

  public getCurrentView(): ManagementView {
    return this.currentView;
  }

  public refresh(): void {
    this.loadCurrentView();
  }

  public destroy(): void {
    this.destroyCurrentInterfaces();
    this.container.innerHTML = '';
  }
}
