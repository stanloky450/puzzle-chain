import Phaser from 'phaser';
import { Move } from '../../../shared/types/models';

export interface VoteRankingData {
  moveId: string;
  votes: {
    upvotes: number;
    downvotes: number;
    score: number;
  };
  isAccepted: boolean;
}

export class VoteTrackingDisplay extends Phaser.GameObjects.Container {
  private background: Phaser.GameObjects.Rectangle;
  private titleText: Phaser.GameObjects.Text;
  private moveRankings: VoteRankingData[] = [];
  private rankingTexts: Phaser.GameObjects.Text[] = [];
  private refreshButton: Phaser.GameObjects.Rectangle;
  private refreshButtonText: Phaser.GameObjects.Text;
  private puzzleId: string;

  constructor(scene: Phaser.Scene, x: number, y: number, puzzleId: string) {
    super(scene, x, y);
    this.puzzleId = puzzleId;

    this.createUI();
    this.scene.add.existing(this);
  }

  private createUI(): void {
    // Background
    this.background = this.scene.add.rectangle(0, 0, 400, 500, 0x2c3e50, 0.9);
    this.add(this.background);

    // Title
    this.titleText = this.scene.add.text(0, -230, 'Move Vote Rankings', {
      fontSize: '18px',
      fontFamily: 'Arial',
      color: '#ffffff',
      align: 'center',
    });
    this.titleText.setOrigin(0.5);
    this.add(this.titleText);

    // Refresh button
    this.refreshButton = this.scene.add.rectangle(150, -230, 80, 30, 0x3498db);
    this.refreshButton.setInteractive({ useHandCursor: true });
    this.refreshButton.on('pointerdown', () => this.refreshVoteData());
    this.add(this.refreshButton);

    this.refreshButtonText = this.scene.add.text(150, -230, 'Refresh', {
      fontSize: '12px',
      fontFamily: 'Arial',
      color: '#ffffff',
      align: 'center',
    });
    this.refreshButtonText.setOrigin(0.5);
    this.add(this.refreshButtonText);

    // Load initial data
    this.refreshVoteData();
  }

  private async refreshVoteData(): Promise<void> {
    try {
      // Check for newly accepted moves
      const checkResponse = await fetch(`/api/votes/${this.puzzleId}/check`);
      const checkData = await checkResponse.json();

      if (checkData.status === 'success' && checkData.newlyAccepted > 0) {
        console.log(`${checkData.newlyAccepted} new moves accepted!`);
        // Emit event for other components to update
        this.scene.events.emit('movesAccepted', checkData.moves);
      }

      // Get vote rankings
      const rankingResponse = await fetch(`/api/votes/${this.puzzleId}/ranking`);
      const rankingData = await rankingResponse.json();

      if (rankingData.status === 'success') {
        this.moveRankings = rankingData.ranking;
        this.updateDisplay();
      }
    } catch (error) {
      console.error('Error refreshing vote data:', error);
    }
  }

  private updateDisplay(): void {
    // Clear existing ranking texts
    this.rankingTexts.forEach((text) => text.destroy());
    this.rankingTexts = [];

    // Display top 10 moves
    const topMoves = this.moveRankings.slice(0, 10);

    topMoves.forEach((ranking, index) => {
      const yPos = -180 + index * 40;

      // Status indicator
      const statusColor = ranking.isAccepted ? '#2ecc71' : '#f39c12';
      const statusText = ranking.isAccepted ? '✓' : '⏳';

      const statusIndicator = this.scene.add.text(-180, yPos, statusText, {
        fontSize: '16px',
        fontFamily: 'Arial',
        color: statusColor,
      });
      this.add(statusIndicator);
      this.rankingTexts.push(statusIndicator);

      // Move info
      const moveText = this.scene.add.text(-160, yPos, `Move ${index + 1}`, {
        fontSize: '14px',
        fontFamily: 'Arial',
        color: '#ffffff',
      });
      this.add(moveText);
      this.rankingTexts.push(moveText);

      // Vote counts
      const voteText = this.scene.add.text(
        50,
        yPos,
        `↑${ranking.votes.upvotes} ↓${ranking.votes.downvotes} (${ranking.votes.score})`,
        {
          fontSize: '12px',
          fontFamily: 'Arial',
          color: '#bdc3c7',
        }
      );
      this.add(voteText);
      this.rankingTexts.push(voteText);

      // Acceptance status
      const statusLabel = this.scene.add.text(
        150,
        yPos,
        ranking.isAccepted ? 'ACCEPTED' : 'PENDING',
        {
          fontSize: '10px',
          fontFamily: 'Arial',
          color: statusColor,
          fontStyle: 'bold',
        }
      );
      this.add(statusLabel);
      this.rankingTexts.push(statusLabel);
    });

    if (topMoves.length === 0) {
      const noMovesText = this.scene.add.text(0, -100, 'No moves submitted yet', {
        fontSize: '14px',
        fontFamily: 'Arial',
        color: '#95a5a6',
        align: 'center',
      });
      noMovesText.setOrigin(0.5);
      this.add(noMovesText);
      this.rankingTexts.push(noMovesText);
    }
  }

  public setVisible(visible: boolean): this {
    super.setVisible(visible);
    return this;
  }

  public updatePuzzleId(puzzleId: string): void {
    this.puzzleId = puzzleId;
    this.refreshVoteData();
  }

  public destroy(): void {
    this.rankingTexts.forEach((text) => text.destroy());
    super.destroy();
  }
}
