import { PuzzleVisualization } from './PuzzleVisualization.js';
import { LogicalTreeVisualization } from './LogicalTreeVisualization.js';
import { MoveSubmissionForm } from './MoveSubmissionForm.js';
import { RealTimeStateManager } from './RealTimeStateManager.js';
import { PuzzleConfigurationInterface } from './PuzzleConfigurationInterface.js';
import { SolutionDetectionInterface } from './SolutionDetectionInterface.js';
import { VoteTrackingDisplay } from './VoteTrackingDisplay.js';
import { ChallengeResolutionInterface } from './ChallengeResolutionInterface.js';
import { ErrorDisplay } from './ErrorDisplay.js';
import { LoadingIndicator } from './LoadingIndicator.js';
import { ApiService } from '../services/ApiService.js';
import { PerformanceMonitor } from './PerformanceMonitor.js';
import { Puzzle, PuzzleState, Move } from '../../../shared/types/models.js';

export class IntegratedPuzzleInterface {
  private container: HTMLElement;
  private apiService: ApiService;
  private performanceMonitor: PerformanceMonitor;
  private currentPuzzle: Puzzle | null = null;
  private currentState: PuzzleState | null = null;
  private components: Map<string, any> = new Map();
  private isInitialized = false;

  constructor(container: HTMLElement) {
    this.container = container;
    this.apiService = new ApiService();
    this.performanceMonitor = new PerformanceMonitor(container, {
      enableRealTimeMonitoring: true,
      displayMetrics: false,
      autoOptimize: true,
    });
    this.setupInterface();
  }

  private setupInterface(): void {
    this.container.innerHTML = `
      <div class="integrated-puzzle-interface">
        <div class="interface-header">
          <h1>Collaborative Logic Puzzle</h1>
          <div class="interface-controls">
            <button id="create-puzzle-btn" class="btn btn-primary">Create New Puzzle</button>
            <button id="load-puzzle-btn" class="btn btn-secondary">Load Puzzle</button>
            <button id="refresh-btn" class="btn btn-outline">Refresh</button>
          </div>
        </div>
        
        <div class="interface-body">
          <!-- Loading and Error States -->
          <div id="loading-container"></div>
          <div id="error-container"></div>
          
          <!-- Main Content Tabs -->
          <div class="tab-container">
            <div class="tab-nav">
              <button class="tab-btn active" data-tab="puzzle">Puzzle</button>
              <button class="tab-btn" data-tab="moves">Moves</button>
              <button class="tab-btn" data-tab="tree">Logic Tree</button>
              <button class="tab-btn" data-tab="votes">Votes</button>
              <button class="tab-btn" data-tab="challenges">Challenges</button>
              <button class="tab-btn" data-tab="admin">Admin</button>
            </div>
            
            <div class="tab-content">
              <!-- Puzzle Tab -->
              <div id="puzzle-tab" class="tab-pane active">
                <div id="puzzle-visualization"></div>
                <div id="solution-detection"></div>
              </div>
              
              <!-- Moves Tab -->
              <div id="moves-tab" class="tab-pane">
                <div id="move-submission"></div>
                <div class="moves-list">
                  <h3>Recent Moves</h3>
                  <div id="moves-display"></div>
                </div>
              </div>
              
              <!-- Tree Tab -->
              <div id="tree-tab" class="tab-pane">
                <div id="logical-tree"></div>
              </div>
              
              <!-- Votes Tab -->
              <div id="votes-tab" class="tab-pane">
                <div id="vote-tracking"></div>
              </div>
              
              <!-- Challenges Tab -->
              <div id="challenges-tab" class="tab-pane">
                <div id="challenge-resolution"></div>
              </div>
              
              <!-- Admin Tab -->
              <div id="admin-tab" class="tab-pane">
                <div id="puzzle-configuration"></div>
                <div class="admin-tools">
                  <h3>Admin Tools</h3>
                  <button id="validate-state-btn" class="btn btn-warning">Validate State</button>
                  <button id="export-puzzle-btn" class="btn btn-info">Export Puzzle</button>
                  <button id="reset-puzzle-btn" class="btn btn-danger">Reset Puzzle</button>
                </div>
              </div>
            </div>
          </div>
        </div>
        
        <!-- Real-time State Manager (Hidden) -->
        <div id="state-manager" style="display: none;"></div>
      </div>
    `;

    this.setupEventListeners();
    this.initializeComponents();
  }

  private setupEventListeners(): void {
    // Tab navigation
    const tabButtons = this.container.querySelectorAll('.tab-btn');
    tabButtons.forEach((button) => {
      button.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        const tabName = target.dataset.tab;
        if (tabName) {
          this.switchTab(tabName);
        }
      });
    });

    // Header controls
    const createBtn = this.container.querySelector('#create-puzzle-btn');
    const loadBtn = this.container.querySelector('#load-puzzle-btn');
    const refreshBtn = this.container.querySelector('#refresh-btn');

    createBtn?.addEventListener('click', () => this.showCreatePuzzleDialog());
    loadBtn?.addEventListener('click', () => this.showLoadPuzzleDialog());
    refreshBtn?.addEventListener('click', () => this.refreshCurrentPuzzle());

    // Admin tools
    const validateBtn = this.container.querySelector('#validate-state-btn');
    const exportBtn = this.container.querySelector('#export-puzzle-btn');
    const resetBtn = this.container.querySelector('#reset-puzzle-btn');

    validateBtn?.addEventListener('click', () => this.validatePuzzleState());
    exportBtn?.addEventListener('click', () => this.exportPuzzle());
    resetBtn?.addEventListener('click', () => this.resetPuzzle());
  }

  private async initializeComponents(): Promise<void> {
    try {
      this.showLoading('Initializing components...');

      // Initialize all components
      const loadingContainer = this.container.querySelector('#loading-container') as HTMLElement;
      const errorContainer = this.container.querySelector('#error-container') as HTMLElement;

      // Core components
      this.components.set('loading', new LoadingIndicator(loadingContainer));
      this.components.set('error', new ErrorDisplay(errorContainer));

      // Puzzle components
      const puzzleContainer = this.container.querySelector('#puzzle-visualization') as HTMLElement;
      this.components.set('puzzle', new PuzzleVisualization(puzzleContainer));

      const treeContainer = this.container.querySelector('#logical-tree') as HTMLElement;
      this.components.set('tree', new LogicalTreeVisualization(treeContainer));

      const moveContainer = this.container.querySelector('#move-submission') as HTMLElement;
      this.components.set('moves', new MoveSubmissionForm(moveContainer));

      const solutionContainer = this.container.querySelector('#solution-detection') as HTMLElement;
      this.components.set('solution', new SolutionDetectionInterface(solutionContainer));

      const voteContainer = this.container.querySelector('#vote-tracking') as HTMLElement;
      this.components.set('votes', new VoteTrackingDisplay(voteContainer));

      const challengeContainer = this.container.querySelector(
        '#challenge-resolution'
      ) as HTMLElement;
      this.components.set('challenges', new ChallengeResolutionInterface(challengeContainer));

      const configContainer = this.container.querySelector('#puzzle-configuration') as HTMLElement;
      this.components.set('config', new PuzzleConfigurationInterface(configContainer));

      const stateContainer = this.container.querySelector('#state-manager') as HTMLElement;
      this.components.set('state', new RealTimeStateManager(stateContainer));

      // Set up component event listeners
      this.setupComponentEventListeners();

      this.hideLoading();
      this.isInitialized = true;

      // Try to load a default puzzle or show create dialog
      await this.initializeDefaultState();
    } catch (error) {
      this.showError('Failed to initialize components', error as Error);
    }
  }

  private setupComponentEventListeners(): void {
    // Move submission events
    const moveComponent = this.components.get('moves');
    if (moveComponent) {
      moveComponent.onMoveSubmitted = async (moveData: any) => {
        await this.handleMoveSubmission(moveData);
      };
    }

    // Solution detection events
    const solutionComponent = this.components.get('solution');
    if (solutionComponent) {
      solutionComponent.onSolutionSubmitted = async (solutionData: any) => {
        await this.handleSolutionSubmission(solutionData);
      };
    }

    // Challenge events
    const challengeComponent = this.components.get('challenges');
    if (challengeComponent) {
      challengeComponent.onChallengeSubmitted = async (challengeData: any) => {
        await this.handleChallengeSubmission(challengeData);
      };
    }

    // Configuration events
    const configComponent = this.components.get('config');
    if (configComponent) {
      configComponent.onConfigurationChanged = async (config: any) => {
        await this.handleConfigurationChange(config);
      };
    }

    // State manager events
    const stateComponent = this.components.get('state');
    if (stateComponent) {
      stateComponent.onStateUpdated = (newState: PuzzleState) => {
        this.handleStateUpdate(newState);
      };
    }
  }

  private async initializeDefaultState(): Promise<void> {
    try {
      // Try to load the most recent puzzle
      const response = await this.apiService.get('/api/puzzle/recent');
      if (response.status === 'success' && response.data) {
        await this.loadPuzzle(response.data.id);
      } else {
        // No recent puzzle, show create dialog
        this.showCreatePuzzleDialog();
      }
    } catch (error) {
      // No recent puzzle available, that's okay
      console.log('No recent puzzle found, ready for new puzzle creation');
    }
  }

  public async loadPuzzle(puzzleId: string): Promise<void> {
    try {
      this.showLoading('Loading puzzle...');

      // Load puzzle data
      const puzzleResponse = await this.apiService.get(`/api/puzzle/${puzzleId}`);
      if (puzzleResponse.status !== 'success') {
        throw new Error('Failed to load puzzle');
      }

      this.currentPuzzle = puzzleResponse.data;

      // Load puzzle state
      const stateResponse = await this.apiService.get(`/api/state/${puzzleId}`);
      if (stateResponse.status === 'success') {
        this.currentState = stateResponse.data;
      }

      // Update all components with new data
      await this.updateAllComponents();

      // Start real-time state monitoring
      const stateManager = this.components.get('state');
      if (stateManager && this.currentPuzzle) {
        stateManager.startMonitoring(this.currentPuzzle.id);
      }

      this.hideLoading();
    } catch (error) {
      this.showError('Failed to load puzzle', error as Error);
    }
  }

  private async updateAllComponents(): Promise<void> {
    if (!this.currentPuzzle || !this.currentState) return;

    // Update puzzle visualization
    const puzzleComponent = this.components.get('puzzle');
    if (puzzleComponent) {
      puzzleComponent.displayPuzzle(this.currentPuzzle, this.currentState);
    }

    // Update tree visualization
    const treeComponent = this.components.get('tree');
    if (treeComponent) {
      const treeResponse = await this.apiService.get(`/api/tree/${this.currentPuzzle.id}`);
      if (treeResponse.status === 'success') {
        treeComponent.displayTree(treeResponse.data);
      }
    }

    // Update move submission form
    const moveComponent = this.components.get('moves');
    if (moveComponent) {
      moveComponent.setPuzzleContext(this.currentPuzzle, this.currentState);
    }

    // Update solution detection
    const solutionComponent = this.components.get('solution');
    if (solutionComponent) {
      solutionComponent.setPuzzleContext(this.currentPuzzle, this.currentState);
    }

    // Update vote tracking
    const voteComponent = this.components.get('votes');
    if (voteComponent) {
      const votesResponse = await this.apiService.get(`/api/votes/${this.currentPuzzle.id}`);
      if (votesResponse.status === 'success') {
        voteComponent.displayVotes(votesResponse.data);
      }
    }

    // Update challenges
    const challengeComponent = this.components.get('challenges');
    if (challengeComponent) {
      const challengesResponse = await this.apiService.get(
        `/api/challenges/${this.currentPuzzle.id}`
      );
      if (challengesResponse.status === 'success') {
        challengeComponent.displayChallenges(challengesResponse.data);
      }
    }

    // Update configuration (admin only)
    const configComponent = this.components.get('config');
    if (configComponent) {
      configComponent.setConfiguration(this.currentPuzzle.config);
    }

    // Update moves display
    this.updateMovesDisplay();
  }

  private updateMovesDisplay(): void {
    if (!this.currentState) return;

    const movesDisplay = this.container.querySelector('#moves-display');
    if (!movesDisplay) return;

    const moves = this.currentState.acceptedMoves || [];
    movesDisplay.innerHTML = moves
      .map(
        (move) => `
      <div class="move-item">
        <div class="move-header">
          <span class="move-number">Move ${move.moveNumber}</span>
          <span class="move-author">${move.author}</span>
          <span class="move-status ${move.status}">${move.status}</span>
        </div>
        <div class="move-content">
          <div class="move-claim"><strong>Claim:</strong> ${move.claim}</div>
          <div class="move-reason"><strong>Reason:</strong> ${move.reason}</div>
          <div class="move-responds-to"><strong>Responds to:</strong> ${move.respondsTo}</div>
        </div>
        <div class="move-votes">
          <span class="upvotes">↑ ${move.votes?.upvotes || 0}</span>
          <span class="downvotes">↓ ${move.votes?.downvotes || 0}</span>
        </div>
      </div>
    `
      )
      .join('');
  }

  private switchTab(tabName: string): void {
    // Update tab buttons
    const tabButtons = this.container.querySelectorAll('.tab-btn');
    tabButtons.forEach((btn) => btn.classList.remove('active'));

    const activeButton = this.container.querySelector(`[data-tab="${tabName}"]`);
    activeButton?.classList.add('active');

    // Update tab content
    const tabPanes = this.container.querySelectorAll('.tab-pane');
    tabPanes.forEach((pane) => pane.classList.remove('active'));

    const activePane = this.container.querySelector(`#${tabName}-tab`);
    activePane?.classList.add('active');
  }

  private async handleMoveSubmission(moveData: any): Promise<void> {
    try {
      this.showLoading('Submitting move...');

      const response = await this.apiService.post('/api/move/submit', moveData);

      if (response.status === 'success') {
        // Refresh puzzle state
        await this.refreshCurrentPuzzle();
        this.showSuccess('Move submitted successfully!');
      } else {
        throw new Error(response.message || 'Failed to submit move');
      }
    } catch (error) {
      this.showError('Failed to submit move', error as Error);
    } finally {
      this.hideLoading();
    }
  }

  private async handleSolutionSubmission(solutionData: any): Promise<void> {
    try {
      this.showLoading('Validating solution...');

      if (!this.currentPuzzle) {
        throw new Error('No puzzle loaded');
      }

      const response = await this.apiService.post(
        `/api/solution/${this.currentPuzzle.id}/validate`,
        solutionData
      );

      if (response.status === 'success') {
        if (response.data.isValid) {
          this.showSuccess('Solution is valid! Puzzle solved!');
        } else {
          this.showError(
            'Solution is not valid',
            new Error(response.data.reason || 'Invalid solution')
          );
        }
        await this.refreshCurrentPuzzle();
      } else {
        throw new Error(response.message || 'Failed to validate solution');
      }
    } catch (error) {
      this.showError('Failed to validate solution', error as Error);
    } finally {
      this.hideLoading();
    }
  }

  private async handleChallengeSubmission(challengeData: any): Promise<void> {
    try {
      this.showLoading('Submitting challenge...');

      const response = await this.apiService.post('/api/move/challenge', challengeData);

      if (response.status === 'success') {
        await this.refreshCurrentPuzzle();
        this.showSuccess('Challenge submitted successfully!');
      } else {
        throw new Error(response.message || 'Failed to submit challenge');
      }
    } catch (error) {
      this.showError('Failed to submit challenge', error as Error);
    } finally {
      this.hideLoading();
    }
  }

  private async handleConfigurationChange(config: any): Promise<void> {
    try {
      if (!this.currentPuzzle) {
        throw new Error('No puzzle loaded');
      }

      this.showLoading('Updating configuration...');

      const response = await this.apiService.put(
        `/api/puzzle/${this.currentPuzzle.id}/config`,
        config
      );

      if (response.status === 'success') {
        this.currentPuzzle.config = { ...this.currentPuzzle.config, ...config };
        this.showSuccess('Configuration updated successfully!');
      } else {
        throw new Error(response.message || 'Failed to update configuration');
      }
    } catch (error) {
      this.showError('Failed to update configuration', error as Error);
    } finally {
      this.hideLoading();
    }
  }

  private handleStateUpdate(newState: PuzzleState): void {
    this.currentState = newState;
    this.updateAllComponents();
  }

  private async refreshCurrentPuzzle(): Promise<void> {
    if (this.currentPuzzle) {
      await this.loadPuzzle(this.currentPuzzle.id);
    }
  }

  private showCreatePuzzleDialog(): void {
    // Switch to admin tab and focus on configuration
    this.switchTab('admin');
    const configComponent = this.components.get('config');
    if (configComponent) {
      configComponent.showCreateDialog();
    }
  }

  private showLoadPuzzleDialog(): void {
    const puzzleId = prompt('Enter puzzle ID to load:');
    if (puzzleId) {
      this.loadPuzzle(puzzleId);
    }
  }

  private async validatePuzzleState(): Promise<void> {
    if (!this.currentPuzzle) {
      this.showError('No puzzle loaded', new Error('No puzzle to validate'));
      return;
    }

    try {
      this.showLoading('Validating puzzle state...');

      const response = await this.apiService.post(
        `/api/debug/check-integrity/${this.currentPuzzle.id}`,
        {}
      );

      if (response.status === 'success') {
        if (response.data.isValid) {
          this.showSuccess('Puzzle state is valid!');
        } else {
          this.showError(
            'Puzzle state has issues',
            new Error(JSON.stringify(response.data.issues))
          );
        }
      } else {
        throw new Error(response.message || 'Failed to validate state');
      }
    } catch (error) {
      this.showError('Failed to validate puzzle state', error as Error);
    } finally {
      this.hideLoading();
    }
  }

  private async exportPuzzle(): Promise<void> {
    if (!this.currentPuzzle || !this.currentState) {
      this.showError('No puzzle loaded', new Error('No puzzle to export'));
      return;
    }

    try {
      const exportData = {
        puzzle: this.currentPuzzle,
        state: this.currentState,
        exportedAt: new Date().toISOString(),
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = `puzzle-${this.currentPuzzle.id}-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      this.showSuccess('Puzzle exported successfully!');
    } catch (error) {
      this.showError('Failed to export puzzle', error as Error);
    }
  }

  private async resetPuzzle(): Promise<void> {
    if (!this.currentPuzzle) {
      this.showError('No puzzle loaded', new Error('No puzzle to reset'));
      return;
    }

    const confirmed = confirm(
      'Are you sure you want to reset this puzzle? This action cannot be undone.'
    );
    if (!confirmed) return;

    try {
      this.showLoading('Resetting puzzle...');

      // This would need to be implemented in the API
      const response = await this.apiService.post(`/api/puzzle/${this.currentPuzzle.id}/reset`, {});

      if (response.status === 'success') {
        await this.refreshCurrentPuzzle();
        this.showSuccess('Puzzle reset successfully!');
      } else {
        throw new Error(response.message || 'Failed to reset puzzle');
      }
    } catch (error) {
      this.showError('Failed to reset puzzle', error as Error);
    } finally {
      this.hideLoading();
    }
  }

  private showLoading(message: string): void {
    const loadingComponent = this.components.get('loading');
    if (loadingComponent) {
      loadingComponent.show(message);
    }
  }

  private hideLoading(): void {
    const loadingComponent = this.components.get('loading');
    if (loadingComponent) {
      loadingComponent.hide();
    }
  }

  private showError(message: string, error: Error): void {
    const errorComponent = this.components.get('error');
    if (errorComponent) {
      errorComponent.showError(message, error);
    }
  }

  private showSuccess(message: string): void {
    // Create a temporary success notification
    const notification = document.createElement('div');
    notification.className = 'success-notification';
    notification.textContent = message;
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #d4edda;
      color: #155724;
      padding: 12px 20px;
      border-radius: 4px;
      border: 1px solid #c3e6cb;
      z-index: 1000;
      animation: slideIn 0.3s ease-out;
    `;

    document.body.appendChild(notification);

    setTimeout(() => {
      notification.style.animation = 'slideOut 0.3s ease-in';
      setTimeout(() => {
        document.body.removeChild(notification);
      }, 300);
    }, 3000);
  }

  public destroy(): void {
    // Clean up components
    this.components.forEach((component) => {
      if (component.destroy) {
        component.destroy();
      }
    });
    this.components.clear();

    // Stop state monitoring
    const stateManager = this.components.get('state');
    if (stateManager) {
      stateManager.stopMonitoring();
    }

    // Clean up performance monitor
    if (this.performanceMonitor) {
      this.performanceMonitor.destroy();
    }

    this.isInitialized = false;
  }
}
