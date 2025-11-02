import Phaser from 'phaser';

export interface Challenge {
  id: string;
  moveId: string;
  challengerId: string;
  reason: string;
  contradiction: string;
  submittedAt: Date;
  status: 'submitted' | 'under_review' | 'resolved_valid' | 'resolved_invalid' | 'dismissed';
  votes?: {
    upvotes: number;
    downvotes: number;
    score: number;
  };
  resolution?: {
    resolvedBy: string;
    resolvedAt: Date;
    decision: 'challenge_upheld' | 'challenge_dismissed' | 'move_modified';
    reasoning: string;
  };
}

export interface ChallengeVoteStats {
  totalVotes: number;
  upholdVotes: number;
  dismissVotes: number;
  needsMoreVotes: boolean;
}

export class ChallengeResolutionInterface extends Phaser.GameObjects.Container {
  private background: Phaser.GameObjects.Rectangle;
  private titleText: Phaser.GameObjects.Text;
  private challengesList: Phaser.GameObjects.Container;
  private refreshButton: Phaser.GameObjects.Rectangle;
  private refreshButtonText: Phaser.GameObjects.Text;
  private activeChallenges: Challenge[] = [];
  private isModerator: boolean;

  constructor(scene: Phaser.Scene, x: number, y: number, isModerator: boolean = false) {
    super(scene, x, y);
    this.isModerator = isModerator;

    this.createUI();
    this.scene.add.existing(this);
    this.loadActiveChallenges();
  }

  private createUI(): void {
    // Background
    this.background = this.scene.add.rectangle(0, 0, 500, 600, 0x2c3e50, 0.95);
    this.add(this.background);

    // Title
    const title = this.isModerator ? 'Challenge Resolution (Moderator)' : 'Active Challenges';
    this.titleText = this.scene.add.text(0, -280, title, {
      fontSize: '18px',
      fontFamily: 'Arial',
      color: '#ffffff',
      align: 'center',
    });
    this.titleText.setOrigin(0.5);
    this.add(this.titleText);

    // Refresh button
    this.refreshButton = this.scene.add.rectangle(180, -280, 80, 30, 0x3498db);
    this.refreshButton.setInteractive({ useHandCursor: true });
    this.refreshButton.on('pointerdown', () => this.loadActiveChallenges());
    this.add(this.refreshButton);

    this.refreshButtonText = this.scene.add.text(180, -280, 'Refresh', {
      fontSize: '12px',
      fontFamily: 'Arial',
      color: '#ffffff',
      align: 'center',
    });
    this.refreshButtonText.setOrigin(0.5);
    this.add(this.refreshButtonText);

    // Challenges list container
    this.challengesList = this.scene.add.container(0, -200);
    this.add(this.challengesList);
  }

  private async loadActiveChallenges(): Promise<void> {
    try {
      const response = await fetch('/api/challenges/active');
      const data = await response.json();

      if (data.status === 'success') {
        this.activeChallenges = data.data.map((challenge: any) => ({
          ...challenge,
          submittedAt: new Date(challenge.submittedAt),
          resolution: challenge.resolution
            ? {
                ...challenge.resolution,
                resolvedAt: new Date(challenge.resolution.resolvedAt),
              }
            : undefined,
        }));

        this.displayChallenges();
      }
    } catch (error) {
      console.error('Error loading challenges:', error);
    }
  }

  private displayChallenges(): void {
    // Clear existing display
    this.challengesList.removeAll(true);

    if (this.activeChallenges.length === 0) {
      const noChallengesToText = this.scene.add.text(0, 0, 'No active challenges', {
        fontSize: '14px',
        fontFamily: 'Arial',
        color: '#95a5a6',
        align: 'center',
      });
      noChallengesToText.setOrigin(0.5);
      this.challengesList.add(noChallengesToText);
      return;
    }

    // Display each challenge
    this.activeChallenges.forEach((challenge, index) => {
      const yPos = index * 120;
      const challengeContainer = this.createChallengeDisplay(challenge, yPos);
      this.challengesList.add(challengeContainer);
    });
  }

  private createChallengeDisplay(challenge: Challenge, yPos: number): Phaser.GameObjects.Container {
    const container = this.scene.add.container(0, yPos);

    // Challenge background
    const bg = this.scene.add.rectangle(0, 0, 460, 110, 0x34495e, 0.8);
    container.add(bg);

    // Challenge info
    const infoText = this.scene.add.text(
      -220,
      -40,
      `Challenge ID: ${challenge.id.substring(0, 12)}...\n` +
        `Move: ${challenge.moveId.substring(0, 12)}...\n` +
        `Reason: ${challenge.reason.substring(0, 50)}${challenge.reason.length > 50 ? '...' : ''}`,
      {
        fontSize: '11px',
        fontFamily: 'Arial',
        color: '#ffffff',
        wordWrap: { width: 200 },
      }
    );
    container.add(infoText);

    // Status indicator
    const statusColor = this.getStatusColor(challenge.status);
    const statusText = this.scene.add.text(220, -40, challenge.status.toUpperCase(), {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: statusColor,
      fontStyle: 'bold',
    });
    statusText.setOrigin(1, 0);
    container.add(statusText);

    // Voting buttons (for community members)
    if (!this.isModerator && challenge.status === 'submitted') {
      this.createVotingButtons(container, challenge);
    }

    // Moderator resolution buttons
    if (this.isModerator && ['submitted', 'under_review'].includes(challenge.status)) {
      this.createModeratorButtons(container, challenge);
    }

    // Vote stats display
    this.displayVoteStats(container, challenge);

    return container;
  }

  private createVotingButtons(container: Phaser.GameObjects.Container, challenge: Challenge): void {
    // Uphold challenge button
    const upholdButton = this.scene.add.rectangle(-50, 30, 80, 25, 0xe74c3c);
    upholdButton.setInteractive({ useHandCursor: true });
    upholdButton.on('pointerdown', () => this.voteOnChallenge(challenge.id, 'uphold_challenge'));
    container.add(upholdButton);

    const upholdText = this.scene.add.text(-50, 30, 'Uphold', {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: '#ffffff',
    });
    upholdText.setOrigin(0.5);
    container.add(upholdText);

    // Dismiss challenge button
    const dismissButton = this.scene.add.rectangle(50, 30, 80, 25, 0x2ecc71);
    dismissButton.setInteractive({ useHandCursor: true });
    dismissButton.on('pointerdown', () => this.voteOnChallenge(challenge.id, 'dismiss_challenge'));
    container.add(dismissButton);

    const dismissText = this.scene.add.text(50, 30, 'Dismiss', {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: '#ffffff',
    });
    dismissText.setOrigin(0.5);
    container.add(dismissText);
  }

  private createModeratorButtons(
    container: Phaser.GameObjects.Container,
    challenge: Challenge
  ): void {
    // Uphold button
    const upholdButton = this.scene.add.rectangle(-80, 30, 70, 25, 0xe74c3c);
    upholdButton.setInteractive({ useHandCursor: true });
    upholdButton.on('pointerdown', () => this.resolveChallenge(challenge.id, 'challenge_upheld'));
    container.add(upholdButton);

    const upholdText = this.scene.add.text(-80, 30, 'Uphold', {
      fontSize: '9px',
      fontFamily: 'Arial',
      color: '#ffffff',
    });
    upholdText.setOrigin(0.5);
    container.add(upholdText);

    // Dismiss button
    const dismissButton = this.scene.add.rectangle(0, 30, 70, 25, 0x2ecc71);
    dismissButton.setInteractive({ useHandCursor: true });
    dismissButton.on('pointerdown', () =>
      this.resolveChallenge(challenge.id, 'challenge_dismissed')
    );
    container.add(dismissButton);

    const dismissText = this.scene.add.text(0, 30, 'Dismiss', {
      fontSize: '9px',
      fontFamily: 'Arial',
      color: '#ffffff',
    });
    dismissText.setOrigin(0.5);
    container.add(dismissText);

    // Modify button
    const modifyButton = this.scene.add.rectangle(80, 30, 70, 25, 0xf39c12);
    modifyButton.setInteractive({ useHandCursor: true });
    modifyButton.on('pointerdown', () => this.resolveChallenge(challenge.id, 'move_modified'));
    container.add(modifyButton);

    const modifyText = this.scene.add.text(80, 30, 'Modify', {
      fontSize: '9px',
      fontFamily: 'Arial',
      color: '#ffffff',
    });
    modifyText.setOrigin(0.5);
    container.add(modifyText);
  }

  private async displayVoteStats(
    container: Phaser.GameObjects.Container,
    challenge: Challenge
  ): Promise<void> {
    try {
      const response = await fetch(`/api/challenges/${challenge.id}/stats`);
      const data = await response.json();

      if (data.status === 'success') {
        const stats: ChallengeVoteStats = data.data;

        const statsText = this.scene.add.text(
          220,
          10,
          `Votes: ${stats.totalVotes} | Uphold: ${stats.upholdVotes} | Dismiss: ${stats.dismissVotes}`,
          {
            fontSize: '9px',
            fontFamily: 'Arial',
            color: '#bdc3c7',
          }
        );
        statsText.setOrigin(1, 0);
        container.add(statsText);

        if (stats.needsMoreVotes) {
          const needsVotesText = this.scene.add.text(
            220,
            25,
            `Needs ${5 - stats.totalVotes} more votes`,
            {
              fontSize: '8px',
              fontFamily: 'Arial',
              color: '#f39c12',
            }
          );
          needsVotesText.setOrigin(1, 0);
          container.add(needsVotesText);
        }
      }
    } catch (error) {
      console.error('Error getting vote stats:', error);
    }
  }

  private async voteOnChallenge(
    challengeId: string,
    vote: 'uphold_challenge' | 'dismiss_challenge'
  ): Promise<void> {
    try {
      const response = await fetch(`/api/challenges/${challengeId}/vote`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ vote }),
      });

      const data = await response.json();

      if (data.status === 'success') {
        console.log('Vote submitted successfully');
        this.loadActiveChallenges(); // Refresh display
      } else {
        console.error('Failed to submit vote:', data.message);
      }
    } catch (error) {
      console.error('Error voting on challenge:', error);
    }
  }

  private async resolveChallenge(
    challengeId: string,
    decision: 'challenge_upheld' | 'challenge_dismissed' | 'move_modified'
  ): Promise<void> {
    // In a real implementation, you'd show a dialog for reasoning input
    const reasoning = prompt(`Enter reasoning for ${decision}:`);

    if (!reasoning) {
      return;
    }

    try {
      const response = await fetch(`/api/challenges/${challengeId}/resolve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ decision, reasoning }),
      });

      const data = await response.json();

      if (data.status === 'success') {
        console.log('Challenge resolved successfully');
        this.loadActiveChallenges(); // Refresh display

        // Emit event for other components
        this.scene.events.emit('challengeResolved', {
          challengeId,
          decision,
          resolvedBy: data.data.resolvedBy,
        });
      } else {
        console.error('Failed to resolve challenge:', data.message);
      }
    } catch (error) {
      console.error('Error resolving challenge:', error);
    }
  }

  private getStatusColor(status: string): string {
    switch (status) {
      case 'submitted':
        return '#f39c12';
      case 'under_review':
        return '#3498db';
      case 'resolved_valid':
        return '#e74c3c';
      case 'resolved_invalid':
        return '#2ecc71';
      case 'dismissed':
        return '#95a5a6';
      default:
        return '#ffffff';
    }
  }

  public setVisible(visible: boolean): this {
    super.setVisible(visible);
    return this;
  }

  public destroy(): void {
    super.destroy();
  }
}
