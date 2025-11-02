import * as Phaser from 'phaser';
import { Puzzle, Move, PuzzleState } from '../../../shared/types/models.js';

export class PuzzleVisualization {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private scrollContainer: Phaser.GameObjects.Container;
  private maskGraphics: Phaser.GameObjects.Graphics;
  private currentPuzzle: Puzzle | null = null;
  private currentState: PuzzleState | null = null;
  private width: number;
  private height: number;

  constructor(scene: Phaser.Scene, x: number, y: number, width: number, height: number) {
    this.scene = scene;
    this.width = width;
    this.height = height;
    this.container = scene.add.container(x, y);
    this.scrollContainer = scene.add.container(0, 0);
    this.container.add(this.scrollContainer);
    this.maskGraphics = scene.add.graphics();
    this.maskGraphics.fillStyle(0xffffff);
    this.maskGraphics.fillRect(x, y, width, height);
    const mask = this.maskGraphics.createGeometryMask();
    this.scrollContainer.setMask(mask);
    this.setupBackground();
  }

  private setupBackground(): void {
    const bg = this.scene.add.graphics();
    bg.fillStyle(0xffffff);
    bg.lineStyle(2, 0xcccccc);
    bg.fillRoundedRect(0, 0, this.width, this.height, 8);
    bg.strokeRoundedRect(0, 0, this.width, this.height, 8);
    this.container.add(bg);
  }

  public setPuzzle(puzzle: Puzzle): void {
    this.currentPuzzle = puzzle;
    this.renderContent();
  }

  public updateState(state: PuzzleState): void {
    this.currentState = state;
    this.renderContent();
  }

  private renderContent(): void {
    this.scrollContainer.removeAll(true);
    if (!this.currentPuzzle) {
      this.showEmptyState();
      return;
    }
    this.renderPuzzleInfo();
  }

  private renderPuzzleInfo(): void {
    if (!this.currentPuzzle) return;
    let yOffset = 20;

    const headerText = this.scene.add.text(30, yOffset, 'Puzzle Seed', {
      fontSize: '16px',
      color: '#333333',
      fontStyle: 'bold',
    });
    this.scrollContainer.add(headerText);
    yOffset += 30;

    const storyText = this.scene.add.text(30, yOffset, `Story: ${this.currentPuzzle.seed.story}`, {
      fontSize: '12px',
      color: '#666666',
      wordWrap: { width: this.width - 60 },
    });
    this.scrollContainer.add(storyText);
    yOffset += storyText.height + 20;

    const constraintsTitle = this.scene.add.text(30, yOffset, 'Constraints:', {
      fontSize: '12px',
      color: '#333333',
      fontStyle: 'bold',
    });
    this.scrollContainer.add(constraintsTitle);
    yOffset += 20;

    this.currentPuzzle.seed.constraints.forEach((constraint) => {
      const bulletText = this.scene.add.text(40, yOffset, `• ${constraint}`, {
        fontSize: '12px',
        color: '#666666',
        wordWrap: { width: this.width - 80 },
      });
      this.scrollContainer.add(bulletText);
      yOffset += bulletText.height + 5;
    });

    yOffset += 15;

    const winTitle = this.scene.add.text(30, yOffset, 'Win Condition:', {
      fontSize: '12px',
      color: '#333333',
      fontStyle: 'bold',
    });
    this.scrollContainer.add(winTitle);
    yOffset += 20;

    const winText = this.scene.add.text(30, yOffset, this.currentPuzzle.seed.winCondition, {
      fontSize: '12px',
      color: '#666666',
      wordWrap: { width: this.width - 60 },
    });
    this.scrollContainer.add(winText);
    yOffset += winText.height + 20;

    if (this.currentState) {
      this.renderCurrentStateInfo(yOffset);
    }
  }

  private renderCurrentStateInfo(yOffset: number): void {
    if (!this.currentState) return;

    const stateTitle = this.scene.add.text(30, yOffset, 'Current State:', {
      fontSize: '14px',
      color: '#333333',
      fontStyle: 'bold',
    });
    this.scrollContainer.add(stateTitle);
    yOffset += 25;

    if (this.currentState.currentLogicalState.length > 0) {
      const factsTitle = this.scene.add.text(30, yOffset, 'Established Facts:', {
        fontSize: '12px',
        color: '#333333',
        fontStyle: 'bold',
      });
      this.scrollContainer.add(factsTitle);
      yOffset += 20;

      this.currentState.currentLogicalState.forEach((fact) => {
        const factText = this.scene.add.text(40, yOffset, `• ${fact}`, {
          fontSize: '12px',
          color: '#666666',
          wordWrap: { width: this.width - 80 },
        });
        this.scrollContainer.add(factText);
        yOffset += factText.height + 5;
      });
      yOffset += 15;
    }

    if (this.currentState.remainingGoals.length > 0) {
      const goalsTitle = this.scene.add.text(30, yOffset, 'Remaining Goals:', {
        fontSize: '12px',
        color: '#333333',
        fontStyle: 'bold',
      });
      this.scrollContainer.add(goalsTitle);
      yOffset += 20;

      this.currentState.remainingGoals.forEach((goal) => {
        const goalText = this.scene.add.text(40, yOffset, `• ${goal}`, {
          fontSize: '12px',
          color: '#666666',
          wordWrap: { width: this.width - 80 },
        });
        this.scrollContainer.add(goalText);
        yOffset += goalText.height + 5;
      });
    }
  }

  private showEmptyState(): void {
    const emptyText = this.scene.add.text(
      this.width / 2,
      this.height / 2,
      'No puzzle loaded.\nSelect a puzzle to view details.',
      {
        fontSize: '16px',
        color: '#666666',
        align: 'center',
      }
    );
    emptyText.setOrigin(0.5);
    this.scrollContainer.add(emptyText);
  }

  public highlightCurrentState(): void {
    // Simple highlight implementation
  }

  public scrollToSection(_section: string): void {
    // Simple scroll implementation
  }

  public resetScroll(): void {
    // Simple reset implementation
  }

  public markAsSolved(solutionPath: Move[]): void {
    // Add visual indicator that puzzle is solved
    const solvedBanner = this.scene.add.rectangle(
      this.width / 2,
      20,
      this.width - 20,
      40,
      0x27ae60,
      0.9
    );

    const solvedText = this.scene.add
      .text(this.width / 2, 20, '🎉 PUZZLE SOLVED! 🎉', {
        fontSize: '16px',
        fontFamily: 'Arial',
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    // Add solution path info
    const pathText = this.scene.add
      .text(this.width / 2, 45, `Solution found in ${solutionPath.length} moves`, {
        fontSize: '12px',
        fontFamily: 'Arial',
        color: '#2c3e50',
      })
      .setOrigin(0.5);

    this.container.add([solvedBanner, solvedText, pathText]);

    // Animate the banner
    this.scene.tweens.add({
      targets: [solvedBanner, solvedText],
      scaleX: { from: 0, to: 1 },
      scaleY: { from: 0, to: 1 },
      duration: 500,
      ease: 'Back.easeOut',
    });
  }

  public clear(): void {
    // Clear current puzzle and state
    this.currentPuzzle = null;
    this.currentState = null;

    // Clear all content
    this.scrollContainer.removeAll(true);

    // Show empty state
    this.showEmptyState();
  }

  public destroy(): void {
    this.maskGraphics.destroy();
    this.container.destroy();
  }
}
