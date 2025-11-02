/**
 * Puzzle List Interface Component
 * Interface for viewing and managing all puzzles
 * Provides filtering, sorting, and quick actions for moderators
 */

import { ModeratorAccess, getModeratorAccess } from '../utils/ModeratorAccess.js';
import { Puzzle, PuzzleStatus } from '../../../shared/types/models.js';
import { GetAllPuzzlesResponse, UpdatePuzzleStatusResponse } from '../../../shared/types/api.js';
import { API_ENDPOINTS } from '../../../shared/constants.js';

export interface PuzzleListOptions {
  showFilters: boolean;
  showActions: boolean;
  itemsPerPage: number;
}

export class PuzzleListInterface {
  private container: HTMLElement;
  private moderatorAccess: ModeratorAccess;
  private options: PuzzleListOptions;
  private puzzles: Puzzle[] = [];
  private filteredPuzzles: Puzzle[] = [];
  private currentPage = 0;
  private totalPuzzles = 0;
  private hasMore = false;
  private currentFilter: PuzzleStatus | 'all' = 'all';
  private sortBy: 'created' | 'status' | 'solved' = 'created';
  private sortOrder: 'asc' | 'desc' = 'desc';
  private onPuzzleSelect?: (puzzle: Puzzle) => void;

  constructor(
    container: HTMLElement,
    options: Partial<PuzzleListOptions> = {},
    onPuzzleSelect?: (puzzle: Puzzle) => void
  ) {
    this.container = container;
    this.moderatorAccess = getModeratorAccess();
    this.onPuzzleSelect = onPuzzleSelect;

    this.options = {
      showFilters: true,
      showActions: true,
      itemsPerPage: 20,
      ...options,
    };

    this.initialize();
  }

  private async initialize(): Promise<void> {
    await this.moderatorAccess.initialize();
    this.render();
    await this.loadPuzzles();
  }

  private render(): void {
    this.container.innerHTML = '';

    const listPanel = document.createElement('div');
    listPanel.className = 'puzzle-list-panel';

    listPanel.innerHTML = `
      <div class="list-header">
        <h2>Puzzle Management</h2>
        <div class="header-actions">
          <button class="refresh-btn" id="refreshBtn">
            <span class="btn-icon">🔄</span>
            Refresh
          </button>
        </div>
      </div>

      ${this.options.showFilters ? this.renderFilters() : ''}
      
      <div class="puzzle-list-content">
        <div class="list-stats">
          <span class="total-count">Total: ${this.totalPuzzles}</span>
          <span class="filtered-count">Showing: ${this.filteredPuzzles.length}</span>
        </div>
        
        <div class="puzzle-grid" id="puzzleGrid">
          ${this.renderLoadingState()}
        </div>
        
        <div class="pagination" id="pagination">
          ${this.renderPagination()}
        </div>
      </div>

      <div class="list-status" id="listStatus" style="display: none;"></div>
    `;

    this.container.appendChild(listPanel);
    this.attachEventListeners();
    this.applyStyles();
  }

  private renderFilters(): string {
    return `
      <div class="list-filters">
        <div class="filter-group">
          <label for="statusFilter">Status:</label>
          <select id="statusFilter" class="filter-select">
            <option value="all" ${this.currentFilter === 'all' ? 'selected' : ''}>All</option>
            <option value="active" ${this.currentFilter === 'active' ? 'selected' : ''}>Active</option>
            <option value="solved" ${this.currentFilter === 'solved' ? 'selected' : ''}>Solved</option>
            <option value="abandoned" ${this.currentFilter === 'abandoned' ? 'selected' : ''}>Abandoned</option>
          </select>
        </div>

        <div class="filter-group">
          <label for="sortBy">Sort by:</label>
          <select id="sortBy" class="filter-select">
            <option value="created" ${this.sortBy === 'created' ? 'selected' : ''}>Created Date</option>
            <option value="status" ${this.sortBy === 'status' ? 'selected' : ''}>Status</option>
            <option value="solved" ${this.sortBy === 'solved' ? 'selected' : ''}>Solved Date</option>
          </select>
        </div>

        <div class="filter-group">
          <label for="sortOrder">Order:</label>
          <select id="sortOrder" class="filter-select">
            <option value="desc" ${this.sortOrder === 'desc' ? 'selected' : ''}>Newest First</option>
            <option value="asc" ${this.sortOrder === 'asc' ? 'selected' : ''}>Oldest First</option>
          </select>
        </div>

        <button class="apply-filters-btn" id="applyFiltersBtn">Apply Filters</button>
      </div>
    `;
  }

  private renderLoadingState(): string {
    return `
      <div class="loading-state">
        <div class="loading-spinner"></div>
        <p>Loading puzzles...</p>
      </div>
    `;
  }

  private renderPuzzleGrid(): string {
    if (this.filteredPuzzles.length === 0) {
      return `
        <div class="empty-state">
          <div class="empty-icon">🧩</div>
          <h3>No puzzles found</h3>
          <p>No puzzles match your current filters.</p>
        </div>
      `;
    }

    return this.filteredPuzzles.map((puzzle) => this.renderPuzzleCard(puzzle)).join('');
  }

  private renderPuzzleCard(puzzle: Puzzle): string {
    const createdDate = new Date(puzzle.createdAt).toLocaleDateString();
    const solvedDate = puzzle.solvedAt
      ? new Date(puzzle.solvedAt).toLocaleDateString()
      : 'Not solved';

    const canManage = this.moderatorAccess.canManagePuzzles();

    return `
      <div class="puzzle-card" data-puzzle-id="${puzzle.id}">
        <div class="card-header">
          <div class="puzzle-status-badge status-${puzzle.status}">${puzzle.status.toUpperCase()}</div>
          <div class="puzzle-id">${puzzle.id}</div>
        </div>

        <div class="card-content">
          <div class="puzzle-story">
            <h4>Story</h4>
            <p>${puzzle.seed.story.substring(0, 150)}${puzzle.seed.story.length > 150 ? '...' : ''}</p>
          </div>

          <div class="puzzle-meta">
            <div class="meta-row">
              <span class="label">Created:</span>
              <span class="value">${createdDate}</span>
            </div>
            <div class="meta-row">
              <span class="label">Solved:</span>
              <span class="value">${solvedDate}</span>
            </div>
            <div class="meta-row">
              <span class="label">Constraints:</span>
              <span class="value">${puzzle.seed.constraints.length}</span>
            </div>
            <div class="meta-row">
              <span class="label">Upvote Threshold:</span>
              <span class="value">${puzzle.config.upvoteThreshold}</span>
            </div>
          </div>
        </div>

        <div class="card-actions">
          <button class="action-btn view-btn" data-action="view" data-puzzle-id="${puzzle.id}">
            <span class="btn-icon">👁️</span>
            View
          </button>
          
          ${
            canManage
              ? `
            <button class="action-btn manage-btn" data-action="manage" data-puzzle-id="${puzzle.id}">
              <span class="btn-icon">⚙️</span>
              Manage
            </button>
            
            ${
              puzzle.status === 'active'
                ? `
              <button class="action-btn status-btn" data-action="solve" data-puzzle-id="${puzzle.id}">
                <span class="btn-icon">✅</span>
                Mark Solved
              </button>
            `
                : ''
            }
            
            ${
              puzzle.status !== 'abandoned'
                ? `
              <button class="action-btn danger-btn" data-action="abandon" data-puzzle-id="${puzzle.id}">
                <span class="btn-icon">⚠️</span>
                Abandon
              </button>
            `
                : ''
            }
          `
              : ''
          }
        </div>
      </div>
    `;
  }

  private renderPagination(): string {
    if (this.filteredPuzzles.length <= this.options.itemsPerPage) {
      return '';
    }

    const totalPages = Math.ceil(this.filteredPuzzles.length / this.options.itemsPerPage);
    const currentPage = this.currentPage;

    return `
      <div class="pagination-controls">
        <button class="page-btn" id="prevPageBtn" ${currentPage === 0 ? 'disabled' : ''}>
          Previous
        </button>
        
        <span class="page-info">
          Page ${currentPage + 1} of ${totalPages}
        </span>
        
        <button class="page-btn" id="nextPageBtn" ${currentPage >= totalPages - 1 ? 'disabled' : ''}>
          Next
        </button>
      </div>
    `;
  }

  private attachEventListeners(): void {
    // Refresh button
    const refreshBtn = this.container.querySelector('#refreshBtn');
    refreshBtn?.addEventListener('click', () => {
      this.loadPuzzles();
    });

    // Filter controls
    if (this.options.showFilters) {
      const applyFiltersBtn = this.container.querySelector('#applyFiltersBtn');
      applyFiltersBtn?.addEventListener('click', () => {
        this.applyFilters();
      });

      // Auto-apply filters on change
      ['statusFilter', 'sortBy', 'sortOrder'].forEach((id) => {
        const element = this.container.querySelector(`#${id}`);
        element?.addEventListener('change', () => {
          this.applyFilters();
        });
      });
    }

    // Puzzle card actions
    this.container.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const actionBtn = target.closest('[data-action]') as HTMLElement;

      if (actionBtn) {
        const action = actionBtn.dataset.action;
        const puzzleId = actionBtn.dataset.puzzleId;

        if (action && puzzleId) {
          this.handlePuzzleAction(action, puzzleId);
        }
      }
    });

    // Pagination
    const prevPageBtn = this.container.querySelector('#prevPageBtn');
    const nextPageBtn = this.container.querySelector('#nextPageBtn');

    prevPageBtn?.addEventListener('click', () => {
      if (this.currentPage > 0) {
        this.currentPage--;
        this.updatePuzzleGrid();
      }
    });

    nextPageBtn?.addEventListener('click', () => {
      const totalPages = Math.ceil(this.filteredPuzzles.length / this.options.itemsPerPage);
      if (this.currentPage < totalPages - 1) {
        this.currentPage++;
        this.updatePuzzleGrid();
      }
    });
  }

  private async loadPuzzles(): Promise<void> {
    try {
      this.showLoadingState();

      const url = new URL(API_ENDPOINTS.GET_ALL_PUZZLES, window.location.origin);
      url.searchParams.set('limit', '100'); // Load more for client-side filtering
      url.searchParams.set('offset', '0');

      const response = await fetch(url.toString());
      const result: GetAllPuzzlesResponse = await response.json();

      if (result.status === 'success' && result.data) {
        this.puzzles = result.data.puzzles;
        this.totalPuzzles = result.data.total;
        this.hasMore = result.data.hasMore;

        this.applyFilters();
        this.showStatusMessage('Puzzles loaded successfully', 'success');
      } else {
        throw new Error(result.error?.message || 'Failed to load puzzles');
      }
    } catch (error) {
      console.error('Error loading puzzles:', error);
      this.showStatusMessage('Failed to load puzzles', 'error');
      this.showErrorState();
    }
  }

  private applyFilters(): void {
    // Get filter values
    const statusFilter =
      (this.container.querySelector('#statusFilter') as HTMLSelectElement)?.value ||
      this.currentFilter;
    const sortBy =
      (this.container.querySelector('#sortBy') as HTMLSelectElement)?.value || this.sortBy;
    const sortOrder =
      (this.container.querySelector('#sortOrder') as HTMLSelectElement)?.value || this.sortOrder;

    this.currentFilter = statusFilter as PuzzleStatus | 'all';
    this.sortBy = sortBy as 'created' | 'status' | 'solved';
    this.sortOrder = sortOrder as 'asc' | 'desc';

    // Apply status filter
    this.filteredPuzzles =
      this.currentFilter === 'all'
        ? [...this.puzzles]
        : this.puzzles.filter((puzzle) => puzzle.status === this.currentFilter);

    // Apply sorting
    this.filteredPuzzles.sort((a, b) => {
      let comparison = 0;

      switch (this.sortBy) {
        case 'created':
          comparison = a.createdAt.getTime() - b.createdAt.getTime();
          break;
        case 'status':
          comparison = a.status.localeCompare(b.status);
          break;
        case 'solved':
          const aTime = a.solvedAt?.getTime() || 0;
          const bTime = b.solvedAt?.getTime() || 0;
          comparison = aTime - bTime;
          break;
      }

      return this.sortOrder === 'desc' ? -comparison : comparison;
    });

    // Reset pagination
    this.currentPage = 0;
    this.updatePuzzleGrid();
    this.updateStats();
  }

  private updatePuzzleGrid(): void {
    const puzzleGrid = this.container.querySelector('#puzzleGrid');
    if (puzzleGrid) {
      puzzleGrid.innerHTML = this.renderPuzzleGrid();
    }

    const pagination = this.container.querySelector('#pagination');
    if (pagination) {
      pagination.innerHTML = this.renderPagination();
    }
  }

  private updateStats(): void {
    const totalCount = this.container.querySelector('.total-count');
    const filteredCount = this.container.querySelector('.filtered-count');

    if (totalCount) {
      totalCount.textContent = `Total: ${this.totalPuzzles}`;
    }

    if (filteredCount) {
      filteredCount.textContent = `Showing: ${this.filteredPuzzles.length}`;
    }
  }

  private async handlePuzzleAction(action: string, puzzleId: string): Promise<void> {
    const puzzle = this.puzzles.find((p) => p.id === puzzleId);
    if (!puzzle) {
      this.showStatusMessage('Puzzle not found', 'error');
      return;
    }

    switch (action) {
      case 'view':
        this.onPuzzleSelect?.(puzzle);
        break;

      case 'manage':
        this.onPuzzleSelect?.(puzzle);
        break;

      case 'solve':
        await this.updatePuzzleStatus(puzzleId, 'solved');
        break;

      case 'abandon':
        if (
          confirm('Are you sure you want to abandon this puzzle? This action cannot be undone.')
        ) {
          await this.updatePuzzleStatus(puzzleId, 'abandoned');
        }
        break;
    }
  }

  private async updatePuzzleStatus(puzzleId: string, status: PuzzleStatus): Promise<void> {
    try {
      const response = await fetch(API_ENDPOINTS.UPDATE_PUZZLE_STATUS.replace(':id', puzzleId), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status }),
      });

      const result: UpdatePuzzleStatusResponse = await response.json();

      if (result.status === 'success' && result.data) {
        // Update local puzzle data
        const puzzleIndex = this.puzzles.findIndex((p) => p.id === puzzleId);
        if (puzzleIndex !== -1) {
          this.puzzles[puzzleIndex] = result.data;
        }

        this.applyFilters();
        this.showStatusMessage(`Puzzle status updated to ${status}`, 'success');
      } else {
        throw new Error(result.error?.message || 'Failed to update puzzle status');
      }
    } catch (error) {
      console.error('Error updating puzzle status:', error);
      this.showStatusMessage('Failed to update puzzle status', 'error');
    }
  }

  private showLoadingState(): void {
    const puzzleGrid = this.container.querySelector('#puzzleGrid');
    if (puzzleGrid) {
      puzzleGrid.innerHTML = this.renderLoadingState();
    }
  }

  private showErrorState(): void {
    const puzzleGrid = this.container.querySelector('#puzzleGrid');
    if (puzzleGrid) {
      puzzleGrid.innerHTML = `
        <div class="error-state">
          <div class="error-icon">❌</div>
          <h3>Failed to load puzzles</h3>
          <p>There was an error loading the puzzle list. Please try refreshing.</p>
          <button class="retry-btn" onclick="this.closest('.puzzle-list-panel').querySelector('#refreshBtn').click()">
            Retry
          </button>
        </div>
      `;
    }
  }

  private showStatusMessage(message: string, type: 'success' | 'error' | 'warning' | 'info'): void {
    const statusElement = this.container.querySelector('#listStatus') as HTMLElement;
    if (statusElement) {
      statusElement.textContent = message;
      statusElement.className = `list-status ${type}`;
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
      .puzzle-list-panel {
        max-width: 1400px;
        margin: 0 auto;
        padding: 20px;
        background: #ffffff;
        border-radius: 12px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }

      .list-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 30px;
        padding-bottom: 20px;
        border-bottom: 2px solid #ecf0f1;
      }

      .list-header h2 {
        margin: 0;
        color: #2c3e50;
        font-size: 28px;
        font-weight: 600;
      }

      .header-actions {
        display: flex;
        gap: 12px;
      }

      .refresh-btn {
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

      .refresh-btn:hover {
        background: #2980b9;
      }

      .list-filters {
        display: flex;
        gap: 20px;
        align-items: end;
        margin-bottom: 30px;
        padding: 20px;
        background: #f8f9fa;
        border-radius: 8px;
        flex-wrap: wrap;
      }

      .filter-group {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      .filter-group label {
        font-size: 14px;
        font-weight: 500;
        color: #495057;
      }

      .filter-select {
        padding: 8px 12px;
        border: 1px solid #ced4da;
        border-radius: 4px;
        font-size: 14px;
        background: white;
        min-width: 120px;
      }

      .apply-filters-btn {
        padding: 8px 16px;
        background: #28a745;
        color: white;
        border: none;
        border-radius: 4px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        height: fit-content;
      }

      .apply-filters-btn:hover {
        background: #218838;
      }

      .puzzle-list-content {
        margin-bottom: 20px;
      }

      .list-stats {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 20px;
        padding: 12px 16px;
        background: #e9ecef;
        border-radius: 6px;
        font-size: 14px;
        color: #495057;
      }

      .puzzle-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
        gap: 20px;
        margin-bottom: 30px;
      }

      .puzzle-card {
        background: #ffffff;
        border: 1px solid #dee2e6;
        border-radius: 8px;
        padding: 20px;
        transition: all 0.2s;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
      }

      .puzzle-card:hover {
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
        transform: translateY(-2px);
      }

      .card-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 16px;
      }

      .puzzle-status-badge {
        padding: 4px 8px;
        border-radius: 12px;
        font-size: 11px;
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

      .puzzle-id {
        font-family: monospace;
        font-size: 12px;
        color: #6c757d;
      }

      .card-content {
        margin-bottom: 16px;
      }

      .puzzle-story h4 {
        margin: 0 0 8px 0;
        color: #2c3e50;
        font-size: 16px;
        font-weight: 600;
      }

      .puzzle-story p {
        margin: 0;
        color: #495057;
        font-size: 14px;
        line-height: 1.4;
      }

      .puzzle-meta {
        margin-top: 16px;
        padding-top: 16px;
        border-top: 1px solid #e9ecef;
      }

      .meta-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 6px;
        font-size: 13px;
      }

      .meta-row:last-child {
        margin-bottom: 0;
      }

      .meta-row .label {
        color: #6c757d;
        font-weight: 500;
      }

      .meta-row .value {
        color: #2c3e50;
        font-weight: 600;
      }

      .card-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }

      .action-btn {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border: none;
        border-radius: 4px;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.2s;
      }

      .view-btn {
        background: #6c757d;
        color: white;
      }

      .view-btn:hover {
        background: #5a6268;
      }

      .manage-btn {
        background: #17a2b8;
        color: white;
      }

      .manage-btn:hover {
        background: #138496;
      }

      .status-btn {
        background: #28a745;
        color: white;
      }

      .status-btn:hover {
        background: #218838;
      }

      .danger-btn {
        background: #dc3545;
        color: white;
      }

      .danger-btn:hover {
        background: #c82333;
      }

      .btn-icon {
        font-size: 14px;
      }

      .pagination-controls {
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 16px;
        margin-top: 20px;
      }

      .page-btn {
        padding: 8px 16px;
        background: #6c757d;
        color: white;
        border: none;
        border-radius: 4px;
        font-size: 14px;
        cursor: pointer;
        transition: background 0.2s;
      }

      .page-btn:hover:not(:disabled) {
        background: #5a6268;
      }

      .page-btn:disabled {
        background: #adb5bd;
        cursor: not-allowed;
      }

      .page-info {
        font-size: 14px;
        color: #495057;
        font-weight: 500;
      }

      .loading-state,
      .empty-state,
      .error-state {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 60px 20px;
        text-align: center;
        grid-column: 1 / -1;
      }

      .loading-spinner {
        width: 40px;
        height: 40px;
        border: 4px solid #f3f3f3;
        border-top: 4px solid #3498db;
        border-radius: 50%;
        animation: spin 1s linear infinite;
        margin-bottom: 16px;
      }

      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }

      .empty-icon,
      .error-icon {
        font-size: 48px;
        margin-bottom: 16px;
        opacity: 0.5;
      }

      .empty-state h3,
      .error-state h3 {
        margin: 0 0 8px 0;
        color: #6c757d;
        font-size: 20px;
      }

      .empty-state p,
      .error-state p {
        margin: 0 0 20px 0;
        color: #6c757d;
        font-size: 14px;
      }

      .retry-btn {
        padding: 10px 20px;
        background: #3498db;
        color: white;
        border: none;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
      }

      .retry-btn:hover {
        background: #2980b9;
      }

      .list-status {
        padding: 12px 16px;
        border-radius: 6px;
        font-size: 14px;
        font-weight: 500;
        margin-top: 20px;
      }

      .list-status.success {
        background: #d4edda;
        color: #155724;
      }

      .list-status.error {
        background: #f8d7da;
        color: #721c24;
      }

      .list-status.warning {
        background: #fff3cd;
        color: #856404;
      }

      .list-status.info {
        background: #d1ecf1;
        color: #0c5460;
      }

      @media (max-width: 768px) {
        .puzzle-list-panel {
          margin: 10px;
          padding: 16px;
        }

        .list-header {
          flex-direction: column;
          align-items: flex-start;
          gap: 16px;
        }

        .list-filters {
          flex-direction: column;
          align-items: stretch;
        }

        .filter-group {
          width: 100%;
        }

        .filter-select {
          min-width: auto;
        }

        .puzzle-grid {
          grid-template-columns: 1fr;
        }

        .list-stats {
          flex-direction: column;
          align-items: flex-start;
          gap: 4px;
        }

        .card-actions {
          justify-content: center;
        }

        .action-btn {
          flex: 1;
          justify-content: center;
        }
      }
    `;

    // Remove existing styles for this component
    const existingStyle = document.querySelector('style[data-component="puzzle-list"]');
    if (existingStyle) {
      existingStyle.remove();
    }

    style.setAttribute('data-component', 'puzzle-list');
    document.head.appendChild(style);
  }

  public refresh(): void {
    this.loadPuzzles();
  }

  public getSelectedPuzzles(): Puzzle[] {
    return this.filteredPuzzles;
  }
}
