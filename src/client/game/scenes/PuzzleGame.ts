import { Scene } from 'phaser';
import * as Phaser from 'phaser';
import { LogicalTreeVisualization } from '../components/LogicalTreeVisualization.js';
import { PuzzleVisualization } from '../components/PuzzleVisualization.js';
import { RealTimeStateManager, StateUpdateEvent } from '../components/RealTimeStateManager.js';
import { SolutionDetectionInterface } from '../components/SolutionDetectionInterface.js';
import {
  PuzzleCompletionWorkflow,
  CompletionNotificationData,
} from '../components/PuzzleCompletionWorkflow.js';
import { LogicalTreeNode, Move, Branch, PuzzleState, Puzzle } from '../../../shared/types/index.js';

export class PuzzleGame extends Scene {
  private treeVisualization!: LogicalTreeVisualization;
  private puzzleVisualization!: PuzzleVisualization;
  private selectedNodeInfo!: Phaser.GameObjects.Text;
  private branchSelector!: Phaser.GameObjects.Container;
  private currentPuzzleId: string = ''; // Used in loadPuzzle method
  private currentPuzzle: Puzzle | null = null;
  private currentBranches: Branch[] = [];
  private stateManager!: RealTimeStateManager;
  private statusIndicator!: Phaser.GameObjects.Container;
  private notificationContainer!: Phaser.GameObjects.Container;
  private activeNotifications: Phaser.GameObjects.Container[] = [];
  private solutionDetectionInterface!: SolutionDetectionInterface;
  private completionWorkflow!: PuzzleCompletionWorkflow;

  constructor() {
    super('PuzzleGame');
  }

  create() {
    this.cameras.main.setBackgroundColor(0xf5f5f5);

    // Create puzzle visualization component (left panel)
    this.puzzleVisualization = new PuzzleVisualization(
      this,
      20, // x
      50, // y
      300, // width
      this.scale.height - 100 // height
    );

    // Create tree visualization component (center)
    this.treeVisualization = new LogicalTreeVisualization(
      this,
      340, // x (after puzzle panel)
      50, // y
      this.scale.width - 640, // width (leave space for puzzle panel and info panel)
      this.scale.height - 100 // height
    );

    // Create info panel for selected node (right panel)
    this.createInfoPanel();

    // Create branch selector
    this.createBranchSelector();

    // Create status indicator
    this.createStatusIndicator();

    // Create notification container
    this.createNotificationContainer();

    // Create solution detection interface
    this.createSolutionDetectionInterface();

    // Create puzzle completion workflow
    this.createCompletionWorkflow();

    // Set up tree visualization callbacks
    this.treeVisualization.onNodeSelect((node: LogicalTreeNode) => {
      this.displayNodeInfo(node);
    });

    this.treeVisualization.onBranchSelect((branchId: string) => {
      this.highlightBranch(branchId);
    });

    // Load sample data for demonstration
    this.loadSamplePuzzle();

    // Setup responsive layout
    this.updateLayout(this.scale.width, this.scale.height);
    this.scale.on('resize', (gameSize: Phaser.Structs.Size) => {
      const { width, height } = gameSize;
      this.updateLayout(width, height);
    });
  }

  private createInfoPanel(): void {
    // Background for info panel
    const infoPanelBg = this.add.graphics();
    infoPanelBg.fillStyle(0xffffff);
    infoPanelBg.lineStyle(2, 0xcccccc);
    infoPanelBg.fillRoundedRect(this.scale.width - 280, 50, 250, this.scale.height - 100, 8);
    infoPanelBg.strokeRoundedRect(this.scale.width - 280, 50, 250, this.scale.height - 100, 8);

    // Title
    this.add
      .text(this.scale.width - 155, 70, 'Selected Move', {
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#333333',
      })
      .setOrigin(0.5, 0);

    // Selected node info text
    this.selectedNodeInfo = this.add.text(
      this.scale.width - 270,
      100,
      'Click on a move to see details',
      {
        fontSize: '12px',
        color: '#666666',
        wordWrap: { width: 230 },
      }
    );
  }

  private createBranchSelector(): void {
    this.branchSelector = this.add.container(50, this.scale.height - 40);

    // Background
    const bg = this.add.graphics();
    bg.fillStyle(0xffffff);
    bg.lineStyle(1, 0xcccccc);
    bg.fillRoundedRect(0, -15, 400, 30, 4);
    bg.strokeRoundedRect(0, -15, 400, 30, 4);
    this.branchSelector.add(bg);

    // Title
    const title = this.add
      .text(10, 0, 'Branches:', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#333333',
      })
      .setOrigin(0, 0.5);
    this.branchSelector.add(title);
  }

  private createStatusIndicator(): void {
    this.statusIndicator = this.add.container(this.scale.width - 200, 20);

    // Background
    const bg = this.add.graphics();
    bg.fillStyle(0xffffff);
    bg.lineStyle(1, 0xcccccc);
    bg.fillRoundedRect(0, 0, 180, 25, 4);
    bg.strokeRoundedRect(0, 0, 180, 25, 4);
    this.statusIndicator.add(bg);

    // Status indicator dot
    const statusDot = this.add.graphics();
    statusDot.fillStyle(0x666666); // Gray by default
    statusDot.fillCircle(15, 12.5, 4);
    this.statusIndicator.add(statusDot);

    // Status text
    const statusText = this.add
      .text(25, 12.5, 'Connecting...', {
        fontSize: '11px',
        color: '#333333',
      })
      .setOrigin(0, 0.5);
    this.statusIndicator.add(statusText);

    // Manual refresh button
    const refreshButton = this.add.graphics();
    refreshButton.fillStyle(0xf0f0f0);
    refreshButton.lineStyle(1, 0xcccccc);
    refreshButton.fillRoundedRect(140, 5, 35, 15, 3);
    refreshButton.strokeRoundedRect(140, 5, 35, 15, 3);

    const refreshText = this.add
      .text(157.5, 12.5, '↻', {
        fontSize: '12px',
        color: '#333333',
      })
      .setOrigin(0.5);

    // Make refresh button interactive
    refreshButton.setInteractive(
      new Phaser.Geom.Rectangle(140, 5, 35, 15),
      Phaser.Geom.Rectangle.Contains
    );

    refreshButton.on('pointerdown', () => {
      this.forceRefresh();
    });

    refreshButton.on('pointerover', () => {
      refreshButton.clear();
      refreshButton.fillStyle(0xe0e0e0);
      refreshButton.lineStyle(1, 0xcccccc);
      refreshButton.fillRoundedRect(140, 5, 35, 15, 3);
      refreshButton.strokeRoundedRect(140, 5, 35, 15, 3);
    });

    refreshButton.on('pointerout', () => {
      refreshButton.clear();
      refreshButton.fillStyle(0xf0f0f0);
      refreshButton.lineStyle(1, 0xcccccc);
      refreshButton.fillRoundedRect(140, 5, 35, 15, 3);
      refreshButton.strokeRoundedRect(140, 5, 35, 15, 3);
    });

    this.statusIndicator.add([refreshButton, refreshText]);
  }

  private createNotificationContainer(): void {
    this.notificationContainer = this.add.container(this.scale.width - 320, 60);
  }

  private createSolutionDetectionInterface(): void {
    // Create solution detection interface at center of screen
    this.solutionDetectionInterface = new SolutionDetectionInterface(
      this,
      this.scale.width / 2,
      this.scale.height / 2
    );

    // Set up event listeners for solution detection
    this.events.on('puzzle-solved', (data: { puzzleId: string; solutionPath: Move[] }) => {
      this.handleSolutionConfirmed(data);
    });

    // Add solution detection button to UI
    this.createSolutionDetectionButton();
  }

  private createCompletionWorkflow(): void {
    // Create completion workflow at center of screen
    this.completionWorkflow = new PuzzleCompletionWorkflow(
      this,
      this.scale.width / 2,
      this.scale.height / 2
    );

    // Set tree visualization reference for solution path highlighting
    this.completionWorkflow.setTreeVisualization(this.treeVisualization);

    // Set up event listeners
    this.events.on('puzzle-completion', (data: CompletionNotificationData) => {
      this.completionWorkflow.showCompletion(data);
    });

    this.events.on('start-new-puzzle', () => {
      this.handleStartNewPuzzle();
    });

    this.events.on(
      'show-tree-view',
      (data: { highlightSolution: boolean; solutionPath: Move[] }) => {
        this.handleShowTreeView(data);
      }
    );
  }

  private createSolutionDetectionButton(): void {
    // Add button to open solution detection interface
    const solutionBtn = this.add
      .rectangle(this.scale.width - 100, 100, 80, 30, 0x3498db)
      .setInteractive({ cursor: 'pointer' })
      .on('pointerdown', () => this.openSolutionDetection());

    const solutionText = this.add
      .text(this.scale.width - 100, 100, 'Solutions', {
        fontSize: '12px',
        fontFamily: 'Arial',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    // Add hover effects
    solutionBtn.on('pointerover', () => {
      solutionBtn.setFillStyle(0x2980b9);
      solutionText.setColor('#ecf0f1');
    });

    solutionBtn.on('pointerout', () => {
      solutionBtn.setFillStyle(0x3498db);
      solutionText.setColor('#ffffff');
    });
  }

  private openSolutionDetection(): void {
    if (this.currentPuzzle && this.stateManager) {
      // Get current puzzle state
      const state = this.stateManager.getCurrentState();
      if (state) {
        this.solutionDetectionInterface.show(this.currentPuzzle, state);
      } else {
        console.error('No puzzle state available for solution detection');
      }
    }
  }

  private handleSolutionConfirmed(data: { puzzleId: string; solutionPath: Move[] }): void {
    // Show puzzle completion notification
    this.showNotification('Puzzle Solved!', 'success');

    // Update puzzle visualization to show solved state
    if (this.puzzleVisualization) {
      this.puzzleVisualization.markAsSolved(data.solutionPath);
    }

    // Update tree visualization to highlight solution path
    if (this.treeVisualization) {
      this.treeVisualization.highlightSolutionPath(data.solutionPath);
    }

    // Fetch completion statistics and show completion workflow
    this.fetchAndShowCompletion(data.puzzleId, data.solutionPath);

    // Refresh state to reflect solved status
    if (this.stateManager) {
      this.stateManager.forceRefresh();
    }
  }

  private async fetchAndShowCompletion(puzzleId: string, solutionPath: Move[]): Promise<void> {
    try {
      // Fetch completion statistics from server
      const response = await fetch(`/api/solution/${puzzleId}/statistics`);
      const data = await response.json();

      if (data.status === 'success') {
        const completionData: CompletionNotificationData = {
          puzzleId,
          solutionPath,
          statistics: data.data.report.basicStats,
          solvedAt: new Date(),
        };

        // Show completion workflow
        this.events.emit('puzzle-completion', completionData);
      } else {
        console.error('Failed to fetch completion statistics:', data.error);
        // Show basic completion without statistics
        const basicCompletionData: CompletionNotificationData = {
          puzzleId,
          solutionPath,
          statistics: {
            totalMoves: solutionPath.length,
            solutionPathLength: solutionPath.length,
            timeToSolution: 0,
            participantCount: 1,
            branchesExplored: 0,
            challengesResolved: 0,
          },
          solvedAt: new Date(),
        };
        this.events.emit('puzzle-completion', basicCompletionData);
      }
    } catch (error) {
      console.error('Error fetching completion statistics:', error);
      // Show basic completion without statistics
      const basicCompletionData: CompletionNotificationData = {
        puzzleId,
        solutionPath,
        statistics: {
          totalMoves: solutionPath.length,
          solutionPathLength: solutionPath.length,
          timeToSolution: 0,
          participantCount: 1,
          branchesExplored: 0,
          challengesResolved: 0,
        },
        solvedAt: new Date(),
      };
      this.events.emit('puzzle-completion', basicCompletionData);
    }
  }

  private handleStartNewPuzzle(): void {
    // Reset current puzzle state
    this.currentPuzzle = null;
    this.currentBranches = [];

    // Clear visualizations
    this.puzzleVisualization.clear();
    this.treeVisualization.resetView();

    // Stop current state manager
    if (this.stateManager) {
      this.stateManager.stopPolling();
    }

    // Emit event for parent components to handle new puzzle creation
    this.events.emit('request-new-puzzle');
  }

  private handleShowTreeView(data: { highlightSolution: boolean; solutionPath: Move[] }): void {
    // Hide completion workflow temporarily
    this.completionWorkflow.hide();

    // Focus on tree visualization
    this.cameras.main.pan(this.scale.width / 2, this.scale.height / 2, 1000, 'Power2');

    // Highlight solution path if requested
    if (data.highlightSolution && data.solutionPath) {
      this.treeVisualization.highlightSolutionPath(data.solutionPath);
    }

    // Show a temporary message
    this.showNotification('Solution path highlighted in tree view', 'success');
  }

  private displayNodeInfo(node: LogicalTreeNode): void {
    const move = node.move;
    const infoText = [
      `Move #${move.moveNumber}`,
      `Status: ${move.status.toUpperCase()}`,
      `Author: ${move.author}`,
      '',
      `Claim: ${move.claim}`,
      '',
      `Reason: ${move.reason}`,
      '',
      `Responds to: ${move.respondsTo === 'root' ? 'Initial puzzle' : `Move ${move.respondsTo}`}`,
      '',
      `Votes: ↑${move.votes.upvotes} ↓${move.votes.downvotes}`,
      '',
      `Submitted: ${new Date(move.submittedAt).toLocaleDateString()}`,
    ].join('\n');

    this.selectedNodeInfo.setText(infoText);
  }

  private highlightBranch(branchId: string): void {
    this.treeVisualization.highlightBranch(branchId);
    this.updateBranchSelector(branchId);
  }

  private updateBranchSelector(selectedBranchId?: string): void {
    // Clear existing branch buttons
    this.branchSelector.removeAll(true);

    // Recreate background
    const bg = this.add.graphics();
    bg.fillStyle(0xffffff);
    bg.lineStyle(1, 0xcccccc);
    bg.fillRoundedRect(0, -15, 400, 30, 4);
    bg.strokeRoundedRect(0, -15, 400, 30, 4);
    this.branchSelector.add(bg);

    // Title
    const title = this.add
      .text(10, 0, 'Branches:', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#333333',
      })
      .setOrigin(0, 0.5);
    this.branchSelector.add(title);

    // Add branch buttons
    let xOffset = 80;
    this.currentBranches.forEach((branch, index) => {
      const isSelected = branch.id === selectedBranchId;
      const buttonColor = isSelected ? 0x2196f3 : 0xf0f0f0;
      const textColor = isSelected ? '#ffffff' : '#333333';

      const button = this.add.graphics();
      button.fillStyle(buttonColor);
      button.lineStyle(1, 0xcccccc);
      button.fillRoundedRect(xOffset, -10, 60, 20, 4);
      button.strokeRoundedRect(xOffset, -10, 60, 20, 4);

      const buttonText = this.add
        .text(xOffset + 30, 0, `Branch ${index + 1}`, {
          fontSize: '10px',
          color: textColor,
        })
        .setOrigin(0.5);

      // Make button interactive
      button.setInteractive(
        new Phaser.Geom.Rectangle(xOffset, -10, 60, 20),
        Phaser.Geom.Rectangle.Contains
      );

      button.on('pointerdown', () => {
        this.selectBranch(branch.id);
      });

      button.on('pointerover', () => {
        if (!isSelected) {
          button.clear();
          button.fillStyle(0xe0e0e0);
          button.lineStyle(1, 0xcccccc);
          button.fillRoundedRect(xOffset, -10, 60, 20, 4);
          button.strokeRoundedRect(xOffset, -10, 60, 20, 4);
        }
      });

      button.on('pointerout', () => {
        if (!isSelected) {
          button.clear();
          button.fillStyle(0xf0f0f0);
          button.lineStyle(1, 0xcccccc);
          button.fillRoundedRect(xOffset, -10, 60, 20, 4);
          button.strokeRoundedRect(xOffset, -10, 60, 20, 4);
        }
      });

      this.branchSelector.add([button, buttonText]);
      xOffset += 70;
    });
  }

  private selectBranch(branchId: string): void {
    this.treeVisualization.highlightBranch(branchId);
    this.updateBranchSelector(branchId);
  }

  private async loadSamplePuzzle(): Promise<void> {
    // For demonstration, create sample data
    // In a real implementation, this would fetch from the API

    // Create sample puzzle
    const samplePuzzle: Puzzle = {
      id: 'puzzle1',
      postId: 'post1',
      seed: {
        story:
          'A wealthy businessman was found dead in his locked study. The room has no windows, and the door was locked from the inside. Three people had access to the house: the butler, the business partner, and the estranged son. Each had a motive, but only one is the murderer.',
        constraints: [
          'The room was locked from the inside with no other exits',
          'Only three people had access to the house that evening',
          'The victim was alive at 8 PM and found dead at 9:15 PM',
          'No signs of forced entry anywhere in the house',
          'The murder weapon must be something found in the study',
        ],
        winCondition:
          'Identify the murderer and explain how they committed the crime despite the locked room',
      },
      config: {
        upvoteThreshold: 10,
        timeWindow: 48,
        allowBranching: true,
      },
      status: 'active',
      createdAt: new Date('2024-01-01T09:00:00Z'),
    };

    this.currentPuzzle = samplePuzzle;

    const sampleMoves: Move[] = [
      {
        id: 'move1',
        puzzleId: 'puzzle1',
        moveNumber: 1,
        claim: 'The butler has access to all rooms',
        reason: 'As stated in the puzzle, the butler has master keys',
        respondsTo: 'root',
        author: 'detective1',
        submittedAt: new Date('2024-01-01T10:00:00Z'),
        status: 'accepted',
        votes: { upvotes: 15, downvotes: 2 },
      },
      {
        id: 'move2',
        puzzleId: 'puzzle1',
        moveNumber: 2,
        claim: 'The murder occurred between 8-9 PM',
        reason: 'Witness testimony places victim alive at 8 PM, body found at 9:15 PM',
        respondsTo: 'move1',
        author: 'detective2',
        submittedAt: new Date('2024-01-01T11:00:00Z'),
        status: 'accepted',
        votes: { upvotes: 12, downvotes: 1 },
      },
      {
        id: 'move3',
        puzzleId: 'puzzle1',
        moveNumber: 3,
        claim: 'The weapon was the candlestick from the library',
        reason: 'Forensics show brass residue matching library candlestick',
        respondsTo: 'move2',
        author: 'detective3',
        submittedAt: new Date('2024-01-01T12:00:00Z'),
        status: 'pending',
        votes: { upvotes: 8, downvotes: 3 },
      },
      {
        id: 'move4',
        puzzleId: 'puzzle1',
        moveNumber: 4,
        claim: 'The weapon was poison, not blunt force',
        reason: 'Alternative theory: victim shows signs of poisoning',
        respondsTo: 'move2',
        author: 'detective4',
        submittedAt: new Date('2024-01-01T12:30:00Z'),
        status: 'challenged',
        votes: { upvotes: 5, downvotes: 7 },
        branchId: 'branch1',
      },
      {
        id: 'move5',
        puzzleId: 'puzzle1',
        moveNumber: 5,
        claim: 'The butler is the murderer',
        reason: 'Had access, motive (inheritance), and opportunity during timeframe',
        respondsTo: 'move3',
        author: 'detective1',
        submittedAt: new Date('2024-01-01T13:00:00Z'),
        status: 'pending',
        votes: { upvotes: 10, downvotes: 4 },
      },
    ];

    const sampleBranches: Branch[] = [
      {
        id: 'main',
        puzzleId: 'puzzle1',
        parentMoveId: 'root',
        moves: sampleMoves.filter((m) => !m.branchId),
        isActive: true,
      },
      {
        id: 'branch1',
        puzzleId: 'puzzle1',
        parentMoveId: 'move2',
        moves: sampleMoves.filter((m) => m.branchId === 'branch1'),
        isActive: true,
      },
    ];

    // Create sample puzzle state
    const sampleState: PuzzleState = {
      puzzleId: 'puzzle1',
      acceptedMoves: sampleMoves.filter((m) => m.status === 'accepted'),
      branches: sampleBranches,
      currentLogicalState: [
        'The butler has access to all rooms',
        'The murder occurred between 8-9 PM',
        'The room was locked from inside',
      ],
      remainingGoals: [
        'Identify the murder weapon',
        'Determine how the killer escaped the locked room',
        "Establish the murderer's identity",
      ],
      isSolved: false,
    };

    // Convert to tree nodes
    const treeNodes: LogicalTreeNode[] = sampleMoves.map((move) => {
      const node: LogicalTreeNode = {
        moveId: move.id,
        move: move,
        children: [],
        depth: this.calculateDepth(move, sampleMoves),
      };
      if (move.branchId) {
        node.branchId = move.branchId;
      }
      return node;
    });

    // Calculate children relationships
    treeNodes.forEach((node) => {
      node.children = treeNodes.filter((child) => child.move.respondsTo === node.moveId);
    });

    this.currentBranches = sampleBranches;

    // Update both visualizations
    this.puzzleVisualization.setPuzzle(samplePuzzle);
    this.puzzleVisualization.updateState(sampleState);
    this.treeVisualization.setTree(treeNodes, sampleBranches);
    this.updateBranchSelector();
  }

  private calculateDepth(move: Move, allMoves: Move[]): number {
    if (move.respondsTo === 'root') return 0;

    const parent = allMoves.find((m) => m.id === move.respondsTo);
    if (!parent) return 0;

    return this.calculateDepth(parent, allMoves) + 1;
  }

  private updateLayout(width: number, height: number): void {
    this.cameras.resize(width, height);

    // Update puzzle visualization size and position (left panel)
    // Note: In a real implementation, you'd want to recreate the visualization
    // with new dimensions, but for this demo we'll keep it simple

    // Update tree visualization size and position (center panel)
    // Note: In a real implementation, you'd want to recreate the tree visualization
    // with new dimensions, but for this demo we'll keep it simple

    // Update info panel position (right panel)
    if (this.selectedNodeInfo) {
      // Reposition info panel elements based on new screen size
      // This is simplified - in practice you'd want to recreate the entire panel
    }

    // Update branch selector position
    if (this.branchSelector) {
      this.branchSelector.setPosition(340, height - 40); // Align with tree visualization
    }

    // Update status indicator position
    if (this.statusIndicator) {
      this.statusIndicator.setPosition(width - 200, 20);
    }

    // Update notification container position
    if (this.notificationContainer) {
      this.notificationContainer.setPosition(width - 320, 60);
    }
  }

  private initializeStateManager(puzzleId: string): void {
    // Clean up existing state manager if any
    if (this.stateManager) {
      this.stateManager.destroy();
    }

    // Create new state manager
    this.stateManager = new RealTimeStateManager({
      puzzleId: puzzleId,
      pollingInterval: 5000, // 5 seconds
      maxRetries: 3,
      retryDelay: 2000, // 2 seconds
      enableNotifications: true,
    });

    // Set up event listeners
    this.stateManager.addEventListener('state_changed', (event) => {
      this.handleStateChange(event);
    });

    this.stateManager.addEventListener('move_accepted', (event) => {
      this.handleMoveAccepted(event);
    });

    this.stateManager.addEventListener('move_rejected', (event) => {
      this.handleMoveRejected(event);
    });

    this.stateManager.addEventListener('puzzle_solved', (event) => {
      this.handlePuzzleSolved(event);
    });

    // Start polling
    this.stateManager.startPolling();
    this.updateStatusIndicator();
  }

  private handleStateChange(event: StateUpdateEvent): void {
    console.log('State changed:', event);
    this.updateStatusIndicator();

    // Update tree visualization if we have new state
    if (event.data.newState) {
      this.updateTreeFromState(event.data.newState);
    }
  }

  private handleMoveAccepted(event: StateUpdateEvent): void {
    console.log('Move(s) accepted:', event);

    if (event.data.affectedMoves && event.data.affectedMoves.length > 0) {
      const moveCount = event.data.affectedMoves.length;
      const message =
        moveCount === 1
          ? `Move #${event.data.affectedMoves[0]?.moveNumber} accepted!`
          : `${moveCount} moves accepted!`;

      this.showNotification(message, 'success');

      // Highlight the accepted moves in the tree
      event.data.affectedMoves.forEach((move) => {
        this.treeVisualization.highlightNode(move.id, 'accepted');
      });
    }
  }

  private handleMoveRejected(event: StateUpdateEvent): void {
    console.log('Move(s) rejected:', event);

    if (event.data.affectedMoves && event.data.affectedMoves.length > 0) {
      const moveCount = event.data.affectedMoves.length;
      const message =
        moveCount === 1
          ? `Move #${event.data.affectedMoves[0]?.moveNumber} rejected`
          : `${moveCount} moves rejected`;

      this.showNotification(message, 'warning');

      // Highlight the rejected moves in the tree
      event.data.affectedMoves.forEach((move) => {
        this.treeVisualization.highlightNode(move.id, 'rejected');
      });
    }
  }

  private handlePuzzleSolved(event: StateUpdateEvent): void {
    console.log('Puzzle solved!', event);
    this.showNotification('🎉 Puzzle Solved! 🎉', 'celebration');

    // Stop polling since puzzle is complete
    if (this.stateManager) {
      this.stateManager.stopPolling();
    }

    // Update status indicator
    this.updateStatusIndicator();
  }

  private updateTreeFromState(state: PuzzleState): void {
    // Convert puzzle state to tree nodes
    const allMoves = [...state.acceptedMoves, ...state.branches.flatMap((b) => b.moves)];

    const treeNodes: LogicalTreeNode[] = allMoves.map((move) => {
      const node: LogicalTreeNode = {
        moveId: move.id,
        move: move,
        children: [],
        depth: this.calculateDepth(move, allMoves),
      };
      if (move.branchId) {
        node.branchId = move.branchId;
      }
      return node;
    });

    // Calculate children relationships
    treeNodes.forEach((node) => {
      node.children = treeNodes.filter((child) => child.move.respondsTo === node.moveId);
    });

    this.currentBranches = state.branches;

    // Update both visualizations
    this.puzzleVisualization.updateState(state);
    this.treeVisualization.setTree(treeNodes, state.branches);
    this.updateBranchSelector();
  }

  private updateStatusIndicator(): void {
    if (!this.stateManager || !this.statusIndicator) {
      return;
    }

    const status = this.stateManager.getStatus();
    const statusDot = this.statusIndicator.list[1] as Phaser.GameObjects.Graphics;
    const statusText = this.statusIndicator.list[2] as Phaser.GameObjects.Text;

    if (status.isPolling) {
      if (status.retryCount > 0) {
        // Connection issues
        statusDot.clear();
        statusDot.fillStyle(0xff9800); // Orange
        statusDot.fillCircle(15, 12.5, 4);
        statusText.setText(`Reconnecting... (${status.retryCount})`);
      } else {
        // Connected and polling
        statusDot.clear();
        statusDot.fillStyle(0x4caf50); // Green
        statusDot.fillCircle(15, 12.5, 4);

        const timeSinceUpdate = Date.now() - status.lastUpdateTime;
        if (timeSinceUpdate < 10000) {
          // Less than 10 seconds
          statusText.setText('Live');
        } else {
          statusText.setText(`Last update: ${Math.floor(timeSinceUpdate / 1000)}s ago`);
        }
      }
    } else {
      // Not polling
      statusDot.clear();
      statusDot.fillStyle(0xf44336); // Red
      statusDot.fillCircle(15, 12.5, 4);
      statusText.setText('Disconnected');
    }
  }

  private showNotification(
    message: string,
    type: 'success' | 'warning' | 'celebration' = 'success'
  ): void {
    const notification = this.add.container(0, this.activeNotifications.length * 45);

    // Background color based on type
    let bgColor: number;
    let textColor: string;
    switch (type) {
      case 'success':
        bgColor = 0x4caf50;
        textColor = '#ffffff';
        break;
      case 'warning':
        bgColor = 0xff9800;
        textColor = '#ffffff';
        break;
      case 'celebration':
        bgColor = 0x9c27b0;
        textColor = '#ffffff';
        break;
    }

    // Background
    const bg = this.add.graphics();
    bg.fillStyle(bgColor);
    bg.fillRoundedRect(0, 0, 300, 35, 6);
    notification.add(bg);

    // Text
    const text = this.add
      .text(15, 17.5, message, {
        fontSize: '12px',
        color: textColor,
        fontStyle: type === 'celebration' ? 'bold' : 'normal',
      })
      .setOrigin(0, 0.5);
    notification.add(text);

    // Close button
    const closeButton = this.add
      .text(280, 17.5, '×', {
        fontSize: '16px',
        color: textColor,
      })
      .setOrigin(0.5)
      .setInteractive()
      .on('pointerdown', () => {
        this.removeNotification(notification);
      });
    notification.add(closeButton);

    // Add to container and track
    this.notificationContainer.add(notification);
    this.activeNotifications.push(notification);

    // Auto-remove after delay
    const autoRemoveDelay = type === 'celebration' ? 8000 : 5000;
    this.time.delayedCall(autoRemoveDelay, () => {
      this.removeNotification(notification);
    });

    // Animate in
    notification.setAlpha(0);
    notification.setScale(0.8);
    this.tweens.add({
      targets: notification,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: 300,
      ease: 'Back.easeOut',
    });
  }

  private removeNotification(notification: Phaser.GameObjects.Container): void {
    const index = this.activeNotifications.indexOf(notification);
    if (index === -1) return;

    // Animate out
    this.tweens.add({
      targets: notification,
      alpha: 0,
      scaleX: 0.8,
      scaleY: 0.8,
      duration: 200,
      ease: 'Power2.easeIn',
      onComplete: () => {
        // Remove from tracking
        this.activeNotifications.splice(index, 1);

        // Remove from container
        this.notificationContainer.remove(notification);
        notification.destroy();

        // Reposition remaining notifications
        this.activeNotifications.forEach((notif, i) => {
          this.tweens.add({
            targets: notif,
            y: i * 45,
            duration: 200,
            ease: 'Power2.easeOut',
          });
        });
      },
    });
  }

  private forceRefresh(): void {
    if (this.stateManager) {
      this.stateManager.forceRefresh();
      this.showNotification('Refreshing...', 'success');
    }
  }

  // Public methods for external control
  public loadPuzzle(puzzleId: string): void {
    this.currentPuzzleId = puzzleId;

    // Initialize real-time state management
    this.initializeStateManager(this.currentPuzzleId);

    // Load initial puzzle data (for demo, still using sample data)
    this.loadSamplePuzzle();
  }

  public loadPuzzleData(puzzle: Puzzle, state?: PuzzleState): void {
    this.currentPuzzle = puzzle;
    this.puzzleVisualization.setPuzzle(puzzle);

    if (state) {
      this.puzzleVisualization.updateState(state);
      this.updateTreeFromState(state);
    }
  }

  public refreshTree(): void {
    if (this.stateManager) {
      this.stateManager.forceRefresh();
    } else {
      // Fallback to sample data if no state manager
      this.loadSamplePuzzle();
    }
  }

  public cleanupResources(): void {
    // Clean up state manager
    if (this.stateManager) {
      this.stateManager.destroy();
    }

    // Clean up notifications
    this.activeNotifications.forEach((notification) => {
      notification.destroy();
    });
    this.activeNotifications = [];
  }
}
