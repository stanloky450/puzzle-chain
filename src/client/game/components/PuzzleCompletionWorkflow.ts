/**
 * Puzzle completion workflow component for the Collaborative Logic Puzzle game
 * Handles completion notifications, solution path highlighting, and post-completion features
 */

import { Scene } from 'phaser';
import { Move, Puzzle } from '../../../shared/types/models.js';
import { LogicalTreeVisualization } from './LogicalTreeVisualization.js';

export interface CompletionStatistics {
  totalMoves: number;
  solutionPathLength: number;
  timeToSolution: number; // in minutes
  participantCount: number;
  branchesExplored: number;
  challengesResolved: number;
}

export interface CompletionNotificationData {
  puzzleId: string;
  solutionPath: Move[];
  statistics: CompletionStatistics;
  solvedAt: Date;
}

export class PuzzleCompletionWorkflow {
  private scene: Scene;
  private container: Phaser.GameObjects.Container;
  private treeVisualization: LogicalTreeVisualization | null = null;

  // UI Elements
  private notificationPanel: Phaser.GameObjects.Container;
  private statisticsPanel: Phaser.GameObjects.Container;
  private solutionPathPanel: Phaser.GameObjects.Container;
  private archivePanel: Phaser.GameObjects.Container;

  // State
  private currentPuzzle: Puzzle | null = null;
  private completionData: CompletionNotificationData | null = null;
  private isVisible: boolean = false;

  constructor(scene: Scene, x: number, y: number) {
    this.scene = scene;
    this.container = scene.add.container(x, y);

    this.createInterface();
    this.setupEventListeners();

    // Initially hidden
    this.container.setVisible(false);
  }

  /**
   * Creates the completion workflow interface
   */
  private createInterface(): void {
    // Main background with celebration theme
    const background = this.scene.add.rectangle(0, 0, 900, 700, 0x1a1a2e, 0.95);
    this.container.add(background);

    // Celebration title with animation
    const title = this.scene.add
      .text(0, -320, '🎉 PUZZLE SOLVED! 🎉', {
        fontSize: '32px',
        fontFamily: 'Arial',
        color: '#f1c40f',
        align: 'center',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    // Add pulsing animation to title
    this.scene.tweens.add({
      targets: title,
      scaleX: { from: 1, to: 1.1 },
      scaleY: { from: 1, to: 1.1 },
      duration: 1000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.container.add(title);

    // Create panels
    this.createNotificationPanel();
    this.createStatisticsPanel();
    this.createSolutionPathPanel();
    this.createArchivePanel();
  }

  /**
   * Creates the completion notification panel
   */
  private createNotificationPanel(): void {
    this.notificationPanel = this.scene.add.container(-300, -200);

    // Panel background
    const panelBg = this.scene.add.rectangle(0, 0, 280, 180, 0x27ae60, 0.9);
    this.notificationPanel.add(panelBg);

    // Panel title
    const panelTitle = this.scene.add
      .text(0, -70, 'Solution Details', {
        fontSize: '18px',
        fontFamily: 'Arial',
        color: '#ffffff',
        align: 'center',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    this.notificationPanel.add(panelTitle);

    this.container.add(this.notificationPanel);
  }

  /**
   * Creates the statistics panel
   */
  private createStatisticsPanel(): void {
    this.statisticsPanel = this.scene.add.container(300, -200);

    // Panel background
    const panelBg = this.scene.add.rectangle(0, 0, 280, 180, 0x3498db, 0.9);
    this.statisticsPanel.add(panelBg);

    // Panel title
    const panelTitle = this.scene.add
      .text(0, -70, 'Puzzle Statistics', {
        fontSize: '18px',
        fontFamily: 'Arial',
        color: '#ffffff',
        align: 'center',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    this.statisticsPanel.add(panelTitle);

    this.container.add(this.statisticsPanel);
  }

  /**
   * Creates the solution path panel
   */
  private createSolutionPathPanel(): void {
    this.solutionPathPanel = this.scene.add.container(0, 50);

    // Panel background
    const panelBg = this.scene.add.rectangle(0, 0, 860, 200, 0x8e44ad, 0.9);
    this.solutionPathPanel.add(panelBg);

    // Panel title
    const panelTitle = this.scene.add
      .text(0, -80, 'Solution Path', {
        fontSize: '20px',
        fontFamily: 'Arial',
        color: '#ffffff',
        align: 'center',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    this.solutionPathPanel.add(panelTitle);

    // View full tree button
    const viewTreeBtn = this.scene.add
      .rectangle(350, -80, 120, 35, 0x9b59b6)
      .setInteractive({ cursor: 'pointer' })
      .on('pointerdown', () => this.showFullTreeView());

    const viewTreeText = this.scene.add
      .text(350, -80, 'View Full Tree', {
        fontSize: '12px',
        fontFamily: 'Arial',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.solutionPathPanel.add([viewTreeBtn, viewTreeText]);
    this.container.add(this.solutionPathPanel);
  }

  /**
   * Creates the archive panel
   */
  private createArchivePanel(): void {
    this.archivePanel = this.scene.add.container(0, 280);

    // Panel background
    const panelBg = this.scene.add.rectangle(0, 0, 860, 120, 0x34495e, 0.9);
    this.archivePanel.add(panelBg);

    // Panel title
    const panelTitle = this.scene.add
      .text(0, -40, 'Puzzle Archive', {
        fontSize: '16px',
        fontFamily: 'Arial',
        color: '#ecf0f1',
        align: 'center',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    this.archivePanel.add(panelTitle);

    // Archive actions
    const shareBtn = this.scene.add
      .rectangle(-150, 20, 120, 35, 0x3498db)
      .setInteractive({ cursor: 'pointer' })
      .on('pointerdown', () => this.shareSolution());

    const shareText = this.scene.add
      .text(-150, 20, 'Share Solution', {
        fontSize: '12px',
        fontFamily: 'Arial',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const exportBtn = this.scene.add
      .rectangle(0, 20, 120, 35, 0x27ae60)
      .setInteractive({ cursor: 'pointer' })
      .on('pointerdown', () => this.exportSolution());

    const exportText = this.scene.add
      .text(0, 20, 'Export Data', {
        fontSize: '12px',
        fontFamily: 'Arial',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const newPuzzleBtn = this.scene.add
      .rectangle(150, 20, 120, 35, 0xe74c3c)
      .setInteractive({ cursor: 'pointer' })
      .on('pointerdown', () => this.startNewPuzzle());

    const newPuzzleText = this.scene.add
      .text(150, 20, 'New Puzzle', {
        fontSize: '12px',
        fontFamily: 'Arial',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.archivePanel.add([
      shareBtn,
      shareText,
      exportBtn,
      exportText,
      newPuzzleBtn,
      newPuzzleText,
    ]);
    this.container.add(this.archivePanel);
  }

  /**
   * Sets up event listeners
   */
  private setupEventListeners(): void {
    // Close button
    const closeBtn = this.scene.add
      .rectangle(420, -320, 40, 40, 0xe74c3c)
      .setInteractive({ cursor: 'pointer' })
      .on('pointerdown', () => this.hide());

    const closeText = this.scene.add
      .text(420, -320, '×', {
        fontSize: '24px',
        fontFamily: 'Arial',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.container.add([closeBtn, closeText]);

    // Listen for puzzle completion events
    this.scene.events.on('puzzle-solved', (data: CompletionNotificationData) => {
      this.showCompletion(data);
    });
  }

  /**
   * Shows the completion workflow with puzzle data
   */
  public async showCompletion(data: CompletionNotificationData): Promise<void> {
    this.completionData = data;

    // Fetch puzzle details
    try {
      const response = await fetch(`/api/puzzle/${data.puzzleId}`);
      const puzzleResponse = await response.json();

      if (puzzleResponse.status === 'success') {
        this.currentPuzzle = puzzleResponse.data.puzzle;
      }
    } catch (error) {
      console.error('Failed to fetch puzzle details:', error);
    }

    // Update displays
    this.updateNotificationPanel(data);
    this.updateStatisticsPanel(data.statistics);
    this.updateSolutionPathPanel(data.solutionPath);

    // Show with animation
    this.container.setVisible(true);
    this.isVisible = true;

    // Animate entrance
    this.container.setAlpha(0);
    this.container.setScale(0.8);

    this.scene.tweens.add({
      targets: this.container,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: 500,
      ease: 'Back.easeOut',
    });

    // Archive the puzzle
    await this.archivePuzzle(data);
  }

  /**
   * Updates the notification panel with completion data
   */
  private updateNotificationPanel(data: CompletionNotificationData): void {
    // Clear existing content (keep background and title)
    this.notificationPanel.list.forEach((child, index) => {
      if (index > 1) child.destroy();
    });

    let yOffset = -30;

    // Puzzle title
    if (this.currentPuzzle) {
      const puzzleTitle = this.scene.add
        .text(
          0,
          yOffset,
          this.wrapText(this.currentPuzzle.seed.story.substring(0, 50) + '...', 25),
          {
            fontSize: '12px',
            fontFamily: 'Arial',
            color: '#ffffff',
            align: 'center',
          }
        )
        .setOrigin(0.5);
      this.notificationPanel.add(puzzleTitle);
      yOffset += 30;
    }

    // Solution time
    const solvedTime = this.scene.add
      .text(0, yOffset, `Solved: ${data.solvedAt.toLocaleDateString()}`, {
        fontSize: '11px',
        fontFamily: 'Arial',
        color: '#ecf0f1',
        align: 'center',
      })
      .setOrigin(0.5);
    this.notificationPanel.add(solvedTime);
    yOffset += 20;

    // Solution path length
    const pathLength = this.scene.add
      .text(0, yOffset, `Solution: ${data.solutionPath.length} moves`, {
        fontSize: '11px',
        fontFamily: 'Arial',
        color: '#ecf0f1',
        align: 'center',
      })
      .setOrigin(0.5);
    this.notificationPanel.add(pathLength);
    yOffset += 20;

    // Celebration message
    const celebrationMsg = this.scene.add
      .text(0, yOffset, '🏆 Congratulations! 🏆', {
        fontSize: '14px',
        fontFamily: 'Arial',
        color: '#f1c40f',
        align: 'center',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    this.notificationPanel.add(celebrationMsg);
  }

  /**
   * Updates the statistics panel
   */
  private updateStatisticsPanel(stats: CompletionStatistics): void {
    // Clear existing content (keep background and title)
    this.statisticsPanel.list.forEach((child, index) => {
      if (index > 1) child.destroy();
    });

    let yOffset = -30;

    const statistics = [
      { label: 'Total Moves:', value: stats.totalMoves.toString() },
      { label: 'Solution Path:', value: `${stats.solutionPathLength} moves` },
      { label: 'Time to Solution:', value: `${Math.round(stats.timeToSolution)} min` },
      { label: 'Participants:', value: stats.participantCount.toString() },
      { label: 'Branches Explored:', value: stats.branchesExplored.toString() },
      { label: 'Challenges:', value: stats.challengesResolved.toString() },
    ];

    statistics.forEach((stat) => {
      const statText = this.scene.add
        .text(0, yOffset, `${stat.label} ${stat.value}`, {
          fontSize: '11px',
          fontFamily: 'Arial',
          color: '#ffffff',
          align: 'center',
        })
        .setOrigin(0.5);
      this.statisticsPanel.add(statText);
      yOffset += 18;
    });
  }

  /**
   * Updates the solution path panel
   */
  private updateSolutionPathPanel(solutionPath: Move[]): void {
    // Clear existing content (keep background, title, and button)
    this.solutionPathPanel.list.forEach((child, index) => {
      if (index > 2) child.destroy();
    });

    // Display solution path as a horizontal sequence
    const maxDisplayMoves = 6;
    const displayMoves = solutionPath.slice(0, maxDisplayMoves);

    let xOffset = -350;
    const yOffset = -20;

    displayMoves.forEach((move, index) => {
      const stepContainer = this.scene.add.container(xOffset, yOffset);

      // Step background with gold theme
      const stepBg = this.scene.add.rectangle(0, 0, 110, 80, 0xf1c40f, 0.9);

      // Step number
      const stepNumber = this.scene.add
        .text(0, -25, `${index + 1}`, {
          fontSize: '16px',
          fontFamily: 'Arial',
          color: '#2c3e50',
          fontStyle: 'bold',
        })
        .setOrigin(0.5);

      // Move claim (truncated)
      const stepClaim = this.scene.add
        .text(0, -5, this.wrapText(move.claim, 15), {
          fontSize: '9px',
          fontFamily: 'Arial',
          color: '#2c3e50',
          align: 'center',
        })
        .setOrigin(0.5);

      // Move number
      const moveNumber = this.scene.add
        .text(0, 20, `Move ${move.moveNumber}`, {
          fontSize: '8px',
          fontFamily: 'Arial',
          color: '#34495e',
        })
        .setOrigin(0.5);

      // Winner crown for final move
      if (index === displayMoves.length - 1) {
        const crown = this.scene.add
          .text(0, -35, '👑', {
            fontSize: '16px',
          })
          .setOrigin(0.5);
        stepContainer.add(crown);
      }

      stepContainer.add([stepBg, stepNumber, stepClaim, moveNumber]);
      this.solutionPathPanel.add(stepContainer);

      xOffset += 120;

      // Add arrow between steps
      if (index < displayMoves.length - 1) {
        const arrow = this.scene.add
          .text(xOffset - 60, yOffset, '→', {
            fontSize: '20px',
            fontFamily: 'Arial',
            color: '#f39c12',
          })
          .setOrigin(0.5);
        this.solutionPathPanel.add(arrow);
      }
    });

    // Show "..." if there are more moves
    if (solutionPath.length > maxDisplayMoves) {
      const moreText = this.scene.add
        .text(xOffset - 60, yOffset, '...', {
          fontSize: '20px',
          fontFamily: 'Arial',
          color: '#95a5a6',
        })
        .setOrigin(0.5);
      this.solutionPathPanel.add(moreText);

      const moreCount = this.scene.add
        .text(xOffset - 60, yOffset + 25, `+${solutionPath.length - maxDisplayMoves} more`, {
          fontSize: '10px',
          fontFamily: 'Arial',
          color: '#7f8c8d',
        })
        .setOrigin(0.5);
      this.solutionPathPanel.add(moreCount);
    }
  }

  /**
   * Shows full tree view with solution path highlighted
   */
  private showFullTreeView(): void {
    if (!this.completionData || !this.treeVisualization) return;

    // Hide completion workflow temporarily
    this.container.setVisible(false);

    // Highlight solution path in tree visualization
    this.treeVisualization.highlightSolutionPath(this.completionData.solutionPath);

    // Show tree visualization
    this.scene.events.emit('show-tree-view', {
      highlightSolution: true,
      solutionPath: this.completionData.solutionPath,
    });
  }

  /**
   * Archives the completed puzzle
   */
  private async archivePuzzle(data: CompletionNotificationData): Promise<void> {
    try {
      const archiveData = {
        puzzleId: data.puzzleId,
        solvedAt: data.solvedAt,
        solutionPath: data.solutionPath.map((move) => move.id),
        statistics: data.statistics,
        archivedAt: new Date(),
      };

      const response = await fetch(`/api/puzzle/${data.puzzleId}/archive`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(archiveData),
      });

      if (response.ok) {
        console.log('Puzzle archived successfully');
      } else {
        console.error('Failed to archive puzzle');
      }
    } catch (error) {
      console.error('Error archiving puzzle:', error);
    }
  }

  /**
   * Shares the solution
   */
  private async shareSolution(): Promise<void> {
    if (!this.completionData || !this.currentPuzzle) return;

    try {
      const shareData = {
        puzzleTitle: this.currentPuzzle.seed.story.substring(0, 100),
        solutionPath: this.completionData.solutionPath,
        statistics: this.completionData.statistics,
        solvedAt: this.completionData.solvedAt,
      };

      // Create shareable link or text
      const shareText = this.generateShareText(shareData);

      // Copy to clipboard if available
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        this.showTemporaryMessage('Solution copied to clipboard!');
      } else {
        // Fallback: show share text in a modal
        this.showShareModal(shareText);
      }
    } catch (error) {
      console.error('Error sharing solution:', error);
      this.showTemporaryMessage('Failed to share solution');
    }
  }

  /**
   * Exports solution data
   */
  private async exportSolution(): Promise<void> {
    if (!this.completionData || !this.currentPuzzle) return;

    try {
      const exportData = {
        puzzle: {
          id: this.currentPuzzle.id,
          title: this.currentPuzzle.seed.story,
          constraints: this.currentPuzzle.seed.constraints,
          winCondition: this.currentPuzzle.seed.winCondition,
        },
        solution: {
          path: this.completionData.solutionPath,
          solvedAt: this.completionData.solvedAt,
          statistics: this.completionData.statistics,
        },
        exportedAt: new Date(),
      };

      // Create downloadable JSON file
      const dataStr = JSON.stringify(exportData, null, 2);
      const dataBlob = new Blob([dataStr], { type: 'application/json' });

      // Create download link
      const url = URL.createObjectURL(dataBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `puzzle-solution-${this.currentPuzzle.id}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      this.showTemporaryMessage('Solution data exported!');
    } catch (error) {
      console.error('Error exporting solution:', error);
      this.showTemporaryMessage('Failed to export solution');
    }
  }

  /**
   * Starts a new puzzle
   */
  private startNewPuzzle(): void {
    // Hide completion workflow
    this.hide();

    // Emit event to start new puzzle
    this.scene.events.emit('start-new-puzzle');
  }

  /**
   * Hides the completion workflow
   */
  public hide(): void {
    if (!this.isVisible) return;

    this.scene.tweens.add({
      targets: this.container,
      alpha: 0,
      scaleX: 0.8,
      scaleY: 0.8,
      duration: 300,
      ease: 'Back.easeIn',
      onComplete: () => {
        this.container.setVisible(false);
        this.isVisible = false;
      },
    });
  }

  /**
   * Sets the tree visualization reference for highlighting
   */
  public setTreeVisualization(treeViz: LogicalTreeVisualization): void {
    this.treeVisualization = treeViz;
  }

  /**
   * Generates share text for the solution
   */
  private generateShareText(shareData: any): string {
    return `🎉 Puzzle Solved! 🎉

"${shareData.puzzleTitle}..."

✅ Solution found in ${shareData.solutionPath.length} moves
⏱️ Solved in ${Math.round(shareData.statistics.timeToSolution)} minutes
👥 ${shareData.statistics.participantCount} participants
🌳 ${shareData.statistics.branchesExplored} branches explored

Great collaborative effort! 🧩`;
  }

  /**
   * Shows a temporary message
   */
  private showTemporaryMessage(message: string): void {
    const messageText = this.scene.add
      .text(0, -100, message, {
        fontSize: '16px',
        fontFamily: 'Arial',
        color: '#27ae60',
        align: 'center',
        backgroundColor: '#ffffff',
        padding: { x: 20, y: 10 },
      })
      .setOrigin(0.5);

    this.container.add(messageText);

    // Fade out after 3 seconds
    this.scene.tweens.add({
      targets: messageText,
      alpha: 0,
      duration: 3000,
      ease: 'Power2.easeOut',
      onComplete: () => messageText.destroy(),
    });
  }

  /**
   * Shows share modal with text
   */
  private showShareModal(shareText: string): void {
    // Create modal background
    const modalBg = this.scene.add.rectangle(0, 0, 600, 400, 0x2c3e50, 0.95);

    // Share text
    const textDisplay = this.scene.add
      .text(0, -50, shareText, {
        fontSize: '14px',
        fontFamily: 'Arial',
        color: '#ecf0f1',
        align: 'center',
        wordWrap: { width: 550 },
      })
      .setOrigin(0.5);

    // Close button
    const closeBtn = this.scene.add
      .rectangle(0, 150, 100, 40, 0xe74c3c)
      .setInteractive({ cursor: 'pointer' })
      .on('pointerdown', () => {
        modalBg.destroy();
        textDisplay.destroy();
        closeBtn.destroy();
        closeBtnText.destroy();
      });

    const closeBtnText = this.scene.add
      .text(0, 150, 'Close', {
        fontSize: '14px',
        fontFamily: 'Arial',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.container.add([modalBg, textDisplay, closeBtn, closeBtnText]);
  }

  /**
   * Wraps text to specified character limit
   */
  private wrapText(text: string, limit: number): string {
    if (text.length <= limit) return text;

    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      if ((currentLine + word).length <= limit) {
        currentLine += (currentLine ? ' ' : '') + word;
      } else {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      }
    }

    if (currentLine) lines.push(currentLine);
    return lines.join('\n');
  }

  /**
   * Gets the container for external positioning
   */
  public getContainer(): Phaser.GameObjects.Container {
    return this.container;
  }

  /**
   * Checks if the workflow is currently visible
   */
  public isShowing(): boolean {
    return this.isVisible;
  }
}
