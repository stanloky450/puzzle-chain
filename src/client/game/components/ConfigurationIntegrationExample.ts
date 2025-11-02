/**
 * Configuration Integration Example
 * Demonstrates how to integrate the puzzle configuration interface
 * with the main game components
 */

import { PuzzleConfigurationInterface } from './PuzzleConfigurationInterface.js';
import { PuzzleManagementInterface } from './PuzzleManagementInterface.js';
import { ModeratorAccess, getModeratorAccess } from '../utils/ModeratorAccess.js';
import { Puzzle } from '../../../shared/types/models.js';

export class ConfigurationIntegrationExample {
  private container: HTMLElement;
  private moderatorAccess: ModeratorAccess;
  private currentPuzzle: Puzzle | null = null;
  private managementInterface: PuzzleManagementInterface | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.moderatorAccess = getModeratorAccess();
    this.initialize();
  }

  private async initialize(): Promise<void> {
    await this.moderatorAccess.initialize();
    this.render();
  }

  private render(): void {
    this.container.innerHTML = `
      <div class="config-integration-example">
        <div class="example-header">
          <h2>Puzzle Configuration Integration Example</h2>
          <p>This example demonstrates the puzzle configuration interface for moderators.</p>
        </div>

        <div class="example-controls">
          <button id="loadSamplePuzzle" class="control-btn">Load Sample Puzzle</button>
          <button id="toggleModerator" class="control-btn">Toggle Moderator Status</button>
          <button id="clearPuzzle" class="control-btn">Clear Puzzle</button>
        </div>

        <div class="moderator-status">
          <strong>Current Status:</strong> 
          <span class="status-badge ${this.moderatorAccess.isModerator() ? 'moderator' : 'user'}">
            ${this.moderatorAccess.isModerator() ? 'Moderator' : 'Regular User'}
          </span>
        </div>

        <div id="managementContainer" class="management-container">
          ${this.currentPuzzle ? '' : '<div class="no-puzzle">No puzzle loaded. Click "Load Sample Puzzle" to begin.</div>'}
        </div>
      </div>
    `;

    this.attachEventListeners();
    this.applyStyles();

    // Load management interface if puzzle exists
    if (this.currentPuzzle) {
      this.loadManagementInterface();
    }
  }

  private attachEventListeners(): void {
    const loadBtn = this.container.querySelector('#loadSamplePuzzle');
    const toggleBtn = this.container.querySelector('#toggleModerator');
    const clearBtn = this.container.querySelector('#clearPuzzle');

    loadBtn?.addEventListener('click', () => {
      this.loadSamplePuzzle();
    });

    toggleBtn?.addEventListener('click', () => {
      this.toggleModeratorStatus();
    });

    clearBtn?.addEventListener('click', () => {
      this.clearPuzzle();
    });
  }

  private loadSamplePuzzle(): void {
    // Create a sample puzzle for demonstration
    this.currentPuzzle = {
      id: 'sample-puzzle-123',
      postId: 'reddit-post-456',
      seed: {
        story:
          'A mysterious locked room contains three chests, each with a different colored key. The room has ancient symbols on the walls that seem to correspond to the chest colors. You must determine which key opens which chest to escape.',
        constraints: [
          'Each chest can only be opened by one specific key',
          'The wall symbols provide clues about key-chest relationships',
          'Opening the wrong chest triggers a trap that resets the puzzle',
          'You have only three attempts before the room seals permanently',
        ],
        winCondition:
          'Successfully open all three chests in the correct order without triggering any traps',
      },
      config: {
        upvoteThreshold: 15,
        timeWindow: 48,
        allowBranching: true,
      },
      status: 'active',
      createdAt: new Date(Date.now() - 86400000), // 1 day ago
      solvedAt: undefined,
    };

    this.loadManagementInterface();
    this.updateStatus();
  }

  private toggleModeratorStatus(): void {
    const currentContext = this.moderatorAccess.getUserContext();
    if (currentContext) {
      // Toggle moderator status
      const newContext = {
        ...currentContext,
        isModerator: !currentContext.isModerator,
      };
      this.moderatorAccess.updateUserContext(newContext);
    } else {
      // Create new context with moderator status
      this.moderatorAccess.updateUserContext({
        userId: 'demo-user-123',
        username: 'DemoUser',
        isModerator: true,
        permissions: {
          canCreatePuzzles: true,
          canConfigurePuzzles: true,
          canManagePuzzles: true,
          canResolveChallenges: true,
          canValidateSolutions: true,
        },
      });
    }

    // Reload the interface with new permissions
    if (this.currentPuzzle) {
      this.loadManagementInterface();
    }
    this.updateStatus();
  }

  private clearPuzzle(): void {
    this.currentPuzzle = null;
    if (this.managementInterface) {
      this.managementInterface.destroy();
      this.managementInterface = null;
    }

    const container = this.container.querySelector('#managementContainer') as HTMLElement;
    container.innerHTML =
      '<div class="no-puzzle">No puzzle loaded. Click "Load Sample Puzzle" to begin.</div>';
  }

  private loadManagementInterface(): void {
    if (!this.currentPuzzle) return;

    // Destroy existing interface
    if (this.managementInterface) {
      this.managementInterface.destroy();
    }

    const container = this.container.querySelector('#managementContainer') as HTMLElement;
    container.innerHTML = '';

    // Create new management interface
    this.managementInterface = new PuzzleManagementInterface(
      container,
      this.currentPuzzle,
      {
        showConfiguration: true,
        showStatusControls: true,
        showOverview: true,
      },
      (updatedPuzzle) => {
        this.currentPuzzle = updatedPuzzle;
        console.log('Puzzle updated:', updatedPuzzle);
      }
    );
  }

  private updateStatus(): void {
    const statusBadge = this.container.querySelector('.status-badge') as HTMLElement;
    if (statusBadge) {
      const isModerator = this.moderatorAccess.isModerator();
      statusBadge.textContent = isModerator ? 'Moderator' : 'Regular User';
      statusBadge.className = `status-badge ${isModerator ? 'moderator' : 'user'}`;
    }
  }

  private applyStyles(): void {
    const style = document.createElement('style');
    style.textContent = `
      .config-integration-example {
        max-width: 1200px;
        margin: 0 auto;
        padding: 20px;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }

      .example-header {
        text-align: center;
        margin-bottom: 30px;
      }

      .example-header h2 {
        margin: 0 0 10px 0;
        color: #2c3e50;
        font-size: 28px;
        font-weight: 600;
      }

      .example-header p {
        margin: 0;
        color: #7f8c8d;
        font-size: 16px;
      }

      .example-controls {
        display: flex;
        justify-content: center;
        gap: 12px;
        margin-bottom: 20px;
        flex-wrap: wrap;
      }

      .control-btn {
        padding: 10px 20px;
        background: #3498db;
        color: white;
        border: none;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.2s;
      }

      .control-btn:hover {
        background: #2980b9;
      }

      .moderator-status {
        text-align: center;
        margin-bottom: 30px;
        padding: 16px;
        background: #f8f9fa;
        border-radius: 8px;
      }

      .status-badge {
        padding: 6px 12px;
        border-radius: 20px;
        font-size: 12px;
        font-weight: 600;
        text-transform: uppercase;
      }

      .status-badge.moderator {
        background: #d4edda;
        color: #155724;
      }

      .status-badge.user {
        background: #f8d7da;
        color: #721c24;
      }

      .management-container {
        margin-top: 30px;
      }

      .no-puzzle {
        text-align: center;
        padding: 60px 20px;
        background: #f8f9fa;
        border: 2px dashed #dee2e6;
        border-radius: 12px;
        color: #6c757d;
        font-size: 18px;
      }

      @media (max-width: 768px) {
        .config-integration-example {
          padding: 16px;
        }

        .example-controls {
          flex-direction: column;
          align-items: center;
        }

        .control-btn {
          width: 200px;
        }
      }
    `;

    // Remove existing styles for this component
    const existingStyle = document.querySelector('style[data-component="config-integration"]');
    if (existingStyle) {
      existingStyle.remove();
    }

    style.setAttribute('data-component', 'config-integration');
    document.head.appendChild(style);
  }

  public destroy(): void {
    if (this.managementInterface) {
      this.managementInterface.destroy();
      this.managementInterface = null;
    }

    this.container.innerHTML = '';

    // Remove component styles
    const style = document.querySelector('style[data-component="config-integration"]');
    if (style) {
      style.remove();
    }
  }
}

// Export for easy integration
export function createConfigurationExample(
  container: HTMLElement
): ConfigurationIntegrationExample {
  return new ConfigurationIntegrationExample(container);
}
