/**
 * Real-time state management for puzzle updates
 * Handles polling, automatic refresh, and notifications
 */

import { PuzzleState, Move } from '../../../shared/types/models.js';
import { GetPuzzleStateResponse } from '../../../shared/types/api.js';

export interface StateUpdateEvent {
  type: 'move_accepted' | 'move_rejected' | 'puzzle_solved' | 'state_changed';
  data: {
    puzzleId: string;
    newState?: PuzzleState;
    affectedMoves?: Move[];
    message?: string;
  };
}

export interface RealTimeStateManagerConfig {
  puzzleId: string;
  pollingInterval: number; // milliseconds
  maxRetries: number;
  retryDelay: number; // milliseconds
  enableNotifications: boolean;
}

export class RealTimeStateManager {
  private config: RealTimeStateManagerConfig;
  private isPolling: boolean = false;
  private pollingTimer: number | null = null;
  private currentState: PuzzleState | null = null;
  private lastUpdateTime: number = 0;
  private retryCount: number = 0;
  private eventListeners: Map<string, ((event: StateUpdateEvent) => void)[]> = new Map();

  constructor(config: RealTimeStateManagerConfig) {
    this.config = config;
    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    // Initialize event listener arrays
    this.eventListeners.set('move_accepted', []);
    this.eventListeners.set('move_rejected', []);
    this.eventListeners.set('puzzle_solved', []);
    this.eventListeners.set('state_changed', []);
  }

  /**
   * Start polling for state updates
   */
  public startPolling(): void {
    if (this.isPolling) {
      return;
    }

    this.isPolling = true;
    this.scheduleNextPoll();
    console.log(`Started real-time polling for puzzle ${this.config.puzzleId}`);
  }

  /**
   * Stop polling for state updates
   */
  public stopPolling(): void {
    if (!this.isPolling) {
      return;
    }

    this.isPolling = false;
    if (this.pollingTimer !== null) {
      clearTimeout(this.pollingTimer);
      this.pollingTimer = null;
    }
    console.log(`Stopped real-time polling for puzzle ${this.config.puzzleId}`);
  }

  /**
   * Force an immediate state refresh
   */
  public async forceRefresh(): Promise<void> {
    try {
      await this.pollForUpdates();
    } catch (error) {
      console.error('Force refresh failed:', error);
    }
  }

  /**
   * Get current cached state
   */
  public getCurrentState(): PuzzleState | null {
    return this.currentState;
  }

  /**
   * Add event listener for state updates
   */
  public addEventListener(
    eventType: StateUpdateEvent['type'],
    callback: (event: StateUpdateEvent) => void
  ): void {
    const listeners = this.eventListeners.get(eventType);
    if (listeners) {
      listeners.push(callback);
    }
  }

  /**
   * Remove event listener
   */
  public removeEventListener(
    eventType: StateUpdateEvent['type'],
    callback: (event: StateUpdateEvent) => void
  ): void {
    const listeners = this.eventListeners.get(eventType);
    if (listeners) {
      const index = listeners.indexOf(callback);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }

  /**
   * Schedule the next polling cycle
   */
  private scheduleNextPoll(): void {
    if (!this.isPolling) {
      return;
    }

    const delay =
      this.retryCount > 0 ? this.config.retryDelay * this.retryCount : this.config.pollingInterval;

    this.pollingTimer = window.setTimeout(async () => {
      try {
        await this.pollForUpdates();
        this.retryCount = 0; // Reset retry count on success
        this.scheduleNextPoll();
      } catch (error) {
        console.error('Polling error:', error);
        this.handlePollingError();
      }
    }, delay);
  }

  /**
   * Poll for state updates from the server
   */
  private async pollForUpdates(): Promise<void> {
    try {
      const response = await fetch(`/api/state/${this.config.puzzleId}`);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result: GetPuzzleStateResponse = await response.json();

      if (result.status === 'error') {
        throw new Error(result.error?.message || 'Unknown API error');
      }

      if (result.data) {
        await this.processStateUpdate(result.data);
      }
    } catch (error) {
      console.error('Failed to poll for updates:', error);
      throw error;
    }
  }

  /**
   * Process a state update and detect changes
   */
  private async processStateUpdate(newState: PuzzleState): Promise<void> {
    const previousState = this.currentState;
    this.currentState = newState;
    this.lastUpdateTime = Date.now();

    if (!previousState) {
      // First state load
      this.emitEvent('state_changed', {
        puzzleId: this.config.puzzleId,
        newState,
        message: 'Initial state loaded',
      });
      return;
    }

    // Detect changes
    const changes = this.detectStateChanges(previousState, newState);

    if (changes.length > 0) {
      // Process each change
      for (const change of changes) {
        this.emitEvent(change.type, {
          puzzleId: this.config.puzzleId,
          newState,
          affectedMoves: change.affectedMoves,
          message: change.message,
        });

        // Show notification if enabled
        if (this.config.enableNotifications) {
          this.showNotification(change);
        }
      }

      // Always emit general state change event
      this.emitEvent('state_changed', {
        puzzleId: this.config.puzzleId,
        newState,
        message: `${changes.length} change(s) detected`,
      });
    }
  }

  /**
   * Detect changes between two puzzle states
   */
  private detectStateChanges(
    oldState: PuzzleState,
    newState: PuzzleState
  ): Array<{
    type: StateUpdateEvent['type'];
    affectedMoves: Move[];
    message: string;
  }> {
    const changes: Array<{
      type: StateUpdateEvent['type'];
      affectedMoves: Move[];
      message: string;
    }> = [];

    // Check if puzzle was solved
    if (!oldState.isSolved && newState.isSolved) {
      changes.push({
        type: 'puzzle_solved',
        affectedMoves: [],
        message: 'Puzzle has been solved!',
      });
    }

    // Check for new accepted moves
    const oldAcceptedIds = new Set(oldState.acceptedMoves.map((m) => m.id));
    const newAcceptedMoves = newState.acceptedMoves.filter((m) => !oldAcceptedIds.has(m.id));

    if (newAcceptedMoves.length > 0) {
      changes.push({
        type: 'move_accepted',
        affectedMoves: newAcceptedMoves,
        message: `${newAcceptedMoves.length} move(s) accepted`,
      });
    }

    // Check for status changes in existing moves
    const oldMoveMap = new Map<string, Move>();
    [...oldState.acceptedMoves, ...oldState.branches.flatMap((b) => b.moves)].forEach((m) => {
      oldMoveMap.set(m.id, m);
    });

    const allNewMoves = [...newState.acceptedMoves, ...newState.branches.flatMap((b) => b.moves)];
    const rejectedMoves: Move[] = [];

    for (const newMove of allNewMoves) {
      const oldMove = oldMoveMap.get(newMove.id);
      if (oldMove && oldMove.status !== newMove.status) {
        if (newMove.status === 'rejected') {
          rejectedMoves.push(newMove);
        }
      }
    }

    if (rejectedMoves.length > 0) {
      changes.push({
        type: 'move_rejected',
        affectedMoves: rejectedMoves,
        message: `${rejectedMoves.length} move(s) rejected`,
      });
    }

    return changes;
  }

  /**
   * Emit an event to all registered listeners
   */
  private emitEvent(eventType: StateUpdateEvent['type'], data: StateUpdateEvent['data']): void {
    const listeners = this.eventListeners.get(eventType);
    if (listeners) {
      const event: StateUpdateEvent = { type: eventType, data };
      listeners.forEach((callback) => {
        try {
          callback(event);
        } catch (error) {
          console.error(`Error in event listener for ${eventType}:`, error);
        }
      });
    }
  }

  /**
   * Show browser notification for state changes
   */
  private showNotification(change: {
    type: StateUpdateEvent['type'];
    affectedMoves: Move[];
    message: string;
  }): void {
    if (!('Notification' in window)) {
      return;
    }

    if (Notification.permission === 'granted') {
      const notification = new Notification('Puzzle Update', {
        body: change.message,
        icon: '/assets/default-icon.png',
        tag: `puzzle-${this.config.puzzleId}`,
      });

      // Auto-close after 5 seconds
      setTimeout(() => {
        notification.close();
      }, 5000);
    } else if (Notification.permission !== 'denied') {
      // Request permission
      Notification.requestPermission().then((permission) => {
        if (permission === 'granted') {
          this.showNotification(change);
        }
      });
    }
  }

  /**
   * Handle polling errors with retry logic
   */
  private handlePollingError(): void {
    this.retryCount++;

    if (this.retryCount >= this.config.maxRetries) {
      console.error(`Max retries (${this.config.maxRetries}) reached. Stopping polling.`);
      this.stopPolling();

      this.emitEvent('state_changed', {
        puzzleId: this.config.puzzleId,
        message: 'Connection lost. Please refresh manually.',
      });
      return;
    }

    console.warn(
      `Polling failed. Retry ${this.retryCount}/${this.config.maxRetries} in ${this.config.retryDelay * this.retryCount}ms`
    );
    this.scheduleNextPoll();
  }

  /**
   * Update configuration
   */
  public updateConfig(newConfig: Partial<RealTimeStateManagerConfig>): void {
    this.config = { ...this.config, ...newConfig };

    // Restart polling if interval changed and currently polling
    if (newConfig.pollingInterval && this.isPolling) {
      this.stopPolling();
      this.startPolling();
    }
  }

  /**
   * Get connection status
   */
  public getStatus(): {
    isPolling: boolean;
    lastUpdateTime: number;
    retryCount: number;
    hasState: boolean;
  } {
    return {
      isPolling: this.isPolling,
      lastUpdateTime: this.lastUpdateTime,
      retryCount: this.retryCount,
      hasState: this.currentState !== null,
    };
  }

  /**
   * Clean up resources
   */
  public destroy(): void {
    this.stopPolling();
    this.eventListeners.clear();
    this.currentState = null;
  }
}
