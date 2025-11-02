import Phaser from 'phaser';

export interface CommentParseStats {
  totalComments: number;
  validMoves: number;
  invalidMoves: number;
  nonMoveComments: number;
  commonErrors: string[];
}

export interface ParsedCommentInfo {
  isMove: boolean;
  isValid: boolean;
  errors: string[];
  commentId: string;
  author: string;
}

export class CommentParsingDisplay extends Phaser.GameObjects.Container {
  private background: Phaser.GameObjects.Rectangle;
  private titleText: Phaser.GameObjects.Text;
  private statsText: Phaser.GameObjects.Text;
  private errorsList: Phaser.GameObjects.Text;
  private parseButton: Phaser.GameObjects.Rectangle;
  private parseButtonText: Phaser.GameObjects.Text;
  private postId: string;
  private puzzleId: string;

  constructor(scene: Phaser.Scene, x: number, y: number, postId: string, puzzleId: string) {
    super(scene, x, y);
    this.postId = postId;
    this.puzzleId = puzzleId;

    this.createUI();
    this.scene.add.existing(this);
  }

  private createUI(): void {
    // Background
    this.background = this.scene.add.rectangle(0, 0, 450, 400, 0x34495e, 0.9);
    this.add(this.background);

    // Title
    this.titleText = this.scene.add.text(0, -180, 'Comment Parsing Status', {
      fontSize: '18px',
      fontFamily: 'Arial',
      color: '#ffffff',
      align: 'center',
    });
    this.titleText.setOrigin(0.5);
    this.add(this.titleText);

    // Parse button
    this.parseButton = this.scene.add.rectangle(0, -140, 120, 35, 0x3498db);
    this.parseButton.setInteractive({ useHandCursor: true });
    this.parseButton.on('pointerdown', () => this.parseComments());
    this.add(this.parseButton);

    this.parseButtonText = this.scene.add.text(0, -140, 'Parse Comments', {
      fontSize: '14px',
      fontFamily: 'Arial',
      color: '#ffffff',
      align: 'center',
    });
    this.parseButtonText.setOrigin(0.5);
    this.add(this.parseButtonText);

    // Statistics display
    this.statsText = this.scene.add.text(
      0,
      -80,
      'Click "Parse Comments" to analyze Reddit comments',
      {
        fontSize: '12px',
        fontFamily: 'Arial',
        color: '#bdc3c7',
        align: 'center',
        wordWrap: { width: 400 },
      }
    );
    this.statsText.setOrigin(0.5);
    this.add(this.statsText);

    // Common errors display
    this.errorsList = this.scene.add.text(0, 50, '', {
      fontSize: '11px',
      fontFamily: 'Arial',
      color: '#e74c3c',
      align: 'left',
      wordWrap: { width: 400 },
    });
    this.errorsList.setOrigin(0.5, 0);
    this.add(this.errorsList);
  }

  private async parseComments(): Promise<void> {
    try {
      this.parseButtonText.setText('Parsing...');
      this.parseButton.setFillStyle(0x95a5a6);

      const response = await fetch(`/api/comments/${this.postId}/parse`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          puzzleId: this.puzzleId,
        }),
      });

      const data = await response.json();

      if (data.status === 'success') {
        this.displayResults(data.data.statistics, data.data.parseResults);

        // Emit event for other components
        this.scene.events.emit('commentsParsed', {
          moves: data.data.processedMoves,
          stats: data.data.statistics,
        });
      } else {
        this.displayError('Failed to parse comments');
      }
    } catch (error) {
      console.error('Error parsing comments:', error);
      this.displayError('Error occurred while parsing comments');
    } finally {
      this.parseButtonText.setText('Parse Comments');
      this.parseButton.setFillStyle(0x3498db);
    }
  }

  private displayResults(stats: CommentParseStats, parseResults: ParsedCommentInfo[]): void {
    // Update statistics display
    const statsText = [
      `Total Comments: ${stats.totalComments}`,
      `Valid Moves: ${stats.validMoves}`,
      `Invalid Moves: ${stats.invalidMoves}`,
      `Non-Move Comments: ${stats.nonMoveComments}`,
      '',
      `Success Rate: ${
        stats.totalComments > 0 ? Math.round((stats.validMoves / stats.totalComments) * 100) : 0
      }%`,
    ].join('\n');

    this.statsText.setText(statsText);

    // Display common errors
    if (stats.commonErrors.length > 0) {
      const errorsText = [
        'Common Format Errors:',
        ...stats.commonErrors.slice(0, 3).map((error, index) => `${index + 1}. ${error}`),
      ].join('\n');

      this.errorsList.setText(errorsText);
    } else {
      this.errorsList.setText('No format errors detected!');
      this.errorsList.setColor('#2ecc71');
    }
  }

  private displayError(message: string): void {
    this.statsText.setText(`Error: ${message}`);
    this.statsText.setColor('#e74c3c');
    this.errorsList.setText('');
  }

  public async getCommentStatistics(): Promise<CommentParseStats | null> {
    try {
      const response = await fetch(`/api/comments/${this.postId}/statistics`);
      const data = await response.json();

      if (data.status === 'success') {
        return data.data;
      }
      return null;
    } catch (error) {
      console.error('Error getting comment statistics:', error);
      return null;
    }
  }

  public updatePostId(postId: string): void {
    this.postId = postId;
  }

  public updatePuzzleId(puzzleId: string): void {
    this.puzzleId = puzzleId;
  }

  public setVisible(visible: boolean): this {
    super.setVisible(visible);
    return this;
  }

  public destroy(): void {
    super.destroy();
  }
}
