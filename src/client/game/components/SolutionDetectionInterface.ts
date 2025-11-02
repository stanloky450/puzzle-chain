/**
 * Solution detection and validation interface for the Collaborative Logic Puzzle game
 * Handles automated solution detection, manual validation, and moderator confirmation
 */

import { Scene } from 'phaser';
import { Move, Puzzle, PuzzleState } from '../../../shared/types/models.js';
import { ValidateSolutionRequest } from '../../../shared/types/api.js';

export interface SolutionCandidate {
  moveId: string;
  move: Move;
  solutionPath: Move[];
  confidence: number;
  requiresModeratorReview: boolean;
  validationErrors: string[];
}

export class SolutionDetectionInterface {
  private scene: Scene;
  private container: Phaser.GameObjects.Container;
  private puzzle: Puzzle | null = null;
  private solutionCandidates: SolutionCandidate[] = [];
  private selectedCandidate: SolutionCandidate | null = null;

  // UI Elements
  private candidatesPanel: Phaser.GameObjects.Container;
  private validationPanel: Phaser.GameObjects.Container;
  private confirmationPanel: Phaser.GameObjects.Container;
  private solutionPathDisplay: Phaser.GameObjects.Container;

  constructor(scene: Scene, x: number, y: number) {
    this.scene = scene;
    this.container = scene.add.container(x, y);

    this.createInterface();
    this.setupEventListeners();
  }

  /**
   * Creates the solution detection interface
   */
  private createInterface(): void {
    // Main background
    const background = this.scene.add.rectangle(0, 0, 800, 600, 0x2c3e50, 0.9);
    this.container.add(background);

    // Title
    const title = this.scene.add
      .text(0, -280, 'Solution Detection & Validation', {
        fontSize: '24px',
        fontFamily: 'Arial',
        color: '#ecf0f1',
        align: 'center',
      })
      .setOrigin(0.5);
    this.container.add(title);

    // Create panels
    this.createCandidatesPanel();
    this.createValidationPanel();
    this.createConfirmationPanel();
    this.createSolutionPathDisplay();

    // Initially hide the interface
    this.container.setVisible(false);
  }

  /**
   * Creates the solution candidates panel
   */
  private createCandidatesPanel(): void {
    this.candidatesPanel = this.scene.add.container(-300, -200);

    // Panel background
    const panelBg = this.scene.add.rectangle(0, 0, 280, 400, 0x34495e, 0.8);
    this.candidatesPanel.add(panelBg);

    // Panel title
    const panelTitle = this.scene.add
      .text(0, -180, 'Solution Candidates', {
        fontSize: '18px',
        fontFamily: 'Arial',
        color: '#ecf0f1',
        align: 'center',
      })
      .setOrigin(0.5);
    this.candidatesPanel.add(panelTitle);

    // Refresh button
    const refreshBtn = this.scene.add
      .rectangle(100, -180, 80, 30, 0x3498db)
      .setInteractive({ cursor: 'pointer' })
      .on('pointerdown', () => this.refreshCandidates());

    const refreshText = this.scene.add
      .text(100, -180, 'Refresh', {
        fontSize: '12px',
        fontFamily: 'Arial',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.candidatesPanel.add([refreshBtn, refreshText]);
    this.container.add(this.candidatesPanel);
  }

  /**
   * Creates the validation panel
   */
  private createValidationPanel(): void {
    this.validationPanel = this.scene.add.container(0, -200);

    // Panel background
    const panelBg = this.scene.add.rectangle(0, 0, 280, 400, 0x34495e, 0.8);
    this.validationPanel.add(panelBg);

    // Panel title
    const panelTitle = this.scene.add
      .text(0, -180, 'Solution Validation', {
        fontSize: '18px',
        fontFamily: 'Arial',
        color: '#ecf0f1',
        align: 'center',
      })
      .setOrigin(0.5);
    this.validationPanel.add(panelTitle);

    // Validate button
    const validateBtn = this.scene.add
      .rectangle(0, 150, 120, 40, 0x27ae60)
      .setInteractive({ cursor: 'pointer' })
      .on('pointerdown', () => this.validateSelectedSolution());

    const validateText = this.scene.add
      .text(0, 150, 'Validate Solution', {
        fontSize: '14px',
        fontFamily: 'Arial',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.validationPanel.add([validateBtn, validateText]);
    this.container.add(this.validationPanel);
  }

  /**
   * Creates the confirmation panel for moderators
   */
  private createConfirmationPanel(): void {
    this.confirmationPanel = this.scene.add.container(300, -200);

    // Panel background
    const panelBg = this.scene.add.rectangle(0, 0, 280, 400, 0x34495e, 0.8);
    this.confirmationPanel.add(panelBg);

    // Panel title
    const panelTitle = this.scene.add
      .text(0, -180, 'Moderator Confirmation', {
        fontSize: '18px',
        fontFamily: 'Arial',
        color: '#ecf0f1',
        align: 'center',
      })
      .setOrigin(0.5);
    this.confirmationPanel.add(panelTitle);

    // Confirm button
    const confirmBtn = this.scene.add
      .rectangle(0, 150, 120, 40, 0xe74c3c)
      .setInteractive({ cursor: 'pointer' })
      .on('pointerdown', () => this.confirmSolution());

    const confirmText = this.scene.add
      .text(0, 150, 'Confirm Solution', {
        fontSize: '14px',
        fontFamily: 'Arial',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.confirmationPanel.add([confirmBtn, confirmText]);
    this.container.add(this.confirmationPanel);
  }

  /**
   * Creates the solution path display
   */
  private createSolutionPathDisplay(): void {
    this.solutionPathDisplay = this.scene.add.container(0, 250);

    // Panel background
    const panelBg = this.scene.add.rectangle(0, 0, 760, 120, 0x34495e, 0.8);
    this.solutionPathDisplay.add(panelBg);

    // Panel title
    const panelTitle = this.scene.add
      .text(0, -40, 'Solution Path', {
        fontSize: '16px',
        fontFamily: 'Arial',
        color: '#ecf0f1',
        align: 'center',
      })
      .setOrigin(0.5);
    this.solutionPathDisplay.add(panelTitle);

    this.container.add(this.solutionPathDisplay);
  }

  /**
   * Sets up event listeners
   */
  private setupEventListeners(): void {
    // Close button
    const closeBtn = this.scene.add
      .rectangle(380, -280, 40, 40, 0xe74c3c)
      .setInteractive({ cursor: 'pointer' })
      .on('pointerdown', () => this.hide());

    const closeText = this.scene.add
      .text(380, -280, '×', {
        fontSize: '24px',
        fontFamily: 'Arial',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.container.add([closeBtn, closeText]);
  }

  /**
   * Shows the solution detection interface
   */
  public show(puzzle: Puzzle, _puzzleState: PuzzleState): void {
    this.puzzle = puzzle;
    this.container.setVisible(true);
    this.refreshCandidates();
  }

  /**
   * Hides the solution detection interface
   */
  public hide(): void {
    this.container.setVisible(false);
    this.selectedCandidate = null;
    this.clearDisplays();
  }

  /**
   * Refreshes solution candidates from the server
   */
  private async refreshCandidates(): Promise<void> {
    if (!this.puzzle) return;

    try {
      const response = await fetch(`/api/solution/${this.puzzle.id}/candidates`);
      const data = await response.json();

      if (data.status === 'success') {
        this.solutionCandidates = data.data.candidates;
        this.displayCandidates();
      } else {
        console.error('Failed to fetch solution candidates:', data.error);
      }
    } catch (error) {
      console.error('Error fetching solution candidates:', error);
    }
  }

  /**
   * Displays solution candidates in the panel
   */
  private displayCandidates(): void {
    // Clear existing candidate displays
    this.candidatesPanel.list.forEach((child) => {
      if (this.candidatesPanel.list.indexOf(child) > 2) {
        // Keep background, title, and refresh button
        child.destroy();
      }
    });

    let yOffset = -140;
    this.solutionCandidates.slice(0, 8).forEach((candidate) => {
      const candidateContainer = this.scene.add.container(0, yOffset);

      // Candidate background
      const bgColor =
        candidate.confidence > 0.7 ? 0x27ae60 : candidate.confidence > 0.4 ? 0xf39c12 : 0x95a5a6;

      const candidateBg = this.scene.add
        .rectangle(0, 0, 260, 35, bgColor, 0.7)
        .setInteractive({ cursor: 'pointer' })
        .on('pointerdown', () => this.selectCandidate(candidate));

      // Candidate text
      const candidateText = this.scene.add.text(-120, -8, `Move ${candidate.move.moveNumber}`, {
        fontSize: '12px',
        fontFamily: 'Arial',
        color: '#ffffff',
      });

      const confidenceText = this.scene.add.text(
        80,
        -8,
        `${Math.round(candidate.confidence * 100)}%`,
        {
          fontSize: '12px',
          fontFamily: 'Arial',
          color: '#ffffff',
        }
      );

      const claimText = this.scene.add.text(
        -120,
        8,
        candidate.move.claim.substring(0, 30) + '...',
        {
          fontSize: '10px',
          fontFamily: 'Arial',
          color: '#ecf0f1',
        }
      );

      candidateContainer.add([candidateBg, candidateText, confidenceText, claimText]);
      this.candidatesPanel.add(candidateContainer);

      yOffset += 40;
    });
  }

  /**
   * Selects a solution candidate for validation
   */
  private selectCandidate(candidate: SolutionCandidate): void {
    this.selectedCandidate = candidate;
    this.displaySelectedCandidate();
    this.displaySolutionPath(candidate.solutionPath);
  }

  /**
   * Displays the selected candidate details
   */
  private displaySelectedCandidate(): void {
    if (!this.selectedCandidate) return;

    // Clear existing validation display
    this.validationPanel.list.forEach((child, index) => {
      if (index > 2) {
        // Keep background, title, and validate button
        child.destroy();
      }
    });

    const candidate = this.selectedCandidate;
    let yOffset = -140;

    // Move details
    const moveText = this.scene.add
      .text(0, yOffset, `Move ${candidate.move.moveNumber}`, {
        fontSize: '14px',
        fontFamily: 'Arial',
        color: '#ecf0f1',
        align: 'center',
      })
      .setOrigin(0.5);
    this.validationPanel.add(moveText);

    yOffset += 25;

    // Claim
    const claimText = this.scene.add
      .text(0, yOffset, 'Claim:', {
        fontSize: '12px',
        fontFamily: 'Arial',
        color: '#bdc3c7',
        align: 'center',
      })
      .setOrigin(0.5);
    this.validationPanel.add(claimText);

    yOffset += 20;

    const claimContent = this.scene.add
      .text(0, yOffset, this.wrapText(candidate.move.claim, 30), {
        fontSize: '10px',
        fontFamily: 'Arial',
        color: '#ecf0f1',
        align: 'center',
      })
      .setOrigin(0.5);
    this.validationPanel.add(claimContent);

    yOffset += 40;

    // Confidence
    const confidenceText = this.scene.add
      .text(0, yOffset, `Confidence: ${Math.round(candidate.confidence * 100)}%`, {
        fontSize: '12px',
        fontFamily: 'Arial',
        color: '#f39c12',
        align: 'center',
      })
      .setOrigin(0.5);
    this.validationPanel.add(confidenceText);

    yOffset += 25;

    // Review status
    if (candidate.requiresModeratorReview) {
      const reviewText = this.scene.add
        .text(0, yOffset, 'Requires Moderator Review', {
          fontSize: '11px',
          fontFamily: 'Arial',
          color: '#e74c3c',
          align: 'center',
        })
        .setOrigin(0.5);
      this.validationPanel.add(reviewText);
    }
  }

  /**
   * Displays the solution path
   */
  private displaySolutionPath(solutionPath: Move[]): void {
    // Clear existing path display
    this.solutionPathDisplay.list.forEach((child, index) => {
      if (index > 1) {
        // Keep background and title
        child.destroy();
      }
    });

    let xOffset = -350;
    const yOffset = 20;

    solutionPath.slice(0, 6).forEach((move, index) => {
      const stepContainer = this.scene.add.container(xOffset, yOffset);

      // Step background
      const stepBg = this.scene.add.rectangle(0, 0, 110, 60, 0x3498db, 0.8);

      // Step number
      const stepNumber = this.scene.add
        .text(0, -20, `${index + 1}`, {
          fontSize: '14px',
          fontFamily: 'Arial',
          color: '#ffffff',
          align: 'center',
        })
        .setOrigin(0.5);

      // Step claim (truncated)
      const stepClaim = this.scene.add
        .text(0, 0, move.claim.substring(0, 15) + '...', {
          fontSize: '9px',
          fontFamily: 'Arial',
          color: '#ecf0f1',
          align: 'center',
        })
        .setOrigin(0.5);

      // Move number
      const moveNumber = this.scene.add
        .text(0, 15, `Move ${move.moveNumber}`, {
          fontSize: '8px',
          fontFamily: 'Arial',
          color: '#bdc3c7',
          align: 'center',
        })
        .setOrigin(0.5);

      stepContainer.add([stepBg, stepNumber, stepClaim, moveNumber]);
      this.solutionPathDisplay.add(stepContainer);

      xOffset += 120;

      // Add arrow between steps
      if (index < solutionPath.length - 1 && index < 5) {
        const arrow = this.scene.add
          .text(xOffset - 60, yOffset, '→', {
            fontSize: '16px',
            fontFamily: 'Arial',
            color: '#95a5a6',
          })
          .setOrigin(0.5);
        this.solutionPathDisplay.add(arrow);
      }
    });

    if (solutionPath.length > 6) {
      const moreText = this.scene.add
        .text(xOffset - 60, yOffset, '...', {
          fontSize: '16px',
          fontFamily: 'Arial',
          color: '#95a5a6',
        })
        .setOrigin(0.5);
      this.solutionPathDisplay.add(moreText);
    }
  }

  /**
   * Validates the selected solution
   */
  private async validateSelectedSolution(): Promise<void> {
    if (!this.selectedCandidate || !this.puzzle) return;

    try {
      const request: ValidateSolutionRequest = {
        puzzleId: this.puzzle.id,
        solutionClaim: this.selectedCandidate.move.claim,
        solutionPath: this.selectedCandidate.solutionPath.map((move) => move.id),
      };

      const response = await fetch(`/api/solution/${this.puzzle.id}/validate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      });

      const data = await response.json();

      if (data.status === 'success') {
        this.displayValidationResult(data.data);
      } else {
        console.error('Solution validation failed:', data.error);
        this.displayValidationError(data.error.message);
      }
    } catch (error) {
      console.error('Error validating solution:', error);
      this.displayValidationError('Failed to validate solution');
    }
  }

  /**
   * Displays validation results
   */
  private displayValidationResult(result: any): void {
    // Clear existing confirmation display
    this.confirmationPanel.list.forEach((child, index) => {
      if (index > 2) {
        // Keep background, title, and confirm button
        child.destroy();
      }
    });

    let yOffset = -140;

    // Validation status
    const statusColor = result.isValid ? '#27ae60' : '#e74c3c';
    const statusText = this.scene.add
      .text(0, yOffset, result.isValid ? 'Valid Solution' : 'Invalid Solution', {
        fontSize: '14px',
        fontFamily: 'Arial',
        color: statusColor,
        align: 'center',
      })
      .setOrigin(0.5);
    this.confirmationPanel.add(statusText);

    yOffset += 30;

    // Win condition satisfaction
    const winConditionText = this.scene.add
      .text(
        0,
        yOffset,
        `Win Condition: ${result.satisfiesWinCondition ? 'Satisfied' : 'Not Satisfied'}`,
        {
          fontSize: '12px',
          fontFamily: 'Arial',
          color: result.satisfiesWinCondition ? '#27ae60' : '#e74c3c',
          align: 'center',
        }
      )
      .setOrigin(0.5);
    this.confirmationPanel.add(winConditionText);

    yOffset += 25;

    // Errors (if any)
    if (result.errors && result.errors.length > 0) {
      const errorsTitle = this.scene.add
        .text(0, yOffset, 'Errors:', {
          fontSize: '11px',
          fontFamily: 'Arial',
          color: '#e74c3c',
          align: 'center',
        })
        .setOrigin(0.5);
      this.confirmationPanel.add(errorsTitle);

      yOffset += 20;

      result.errors.slice(0, 3).forEach((error: string) => {
        const errorText = this.scene.add
          .text(0, yOffset, this.wrapText(error, 25), {
            fontSize: '9px',
            fontFamily: 'Arial',
            color: '#ecf0f1',
            align: 'center',
          })
          .setOrigin(0.5);
        this.confirmationPanel.add(errorText);
        yOffset += 15;
      });
    }
  }

  /**
   * Displays validation error
   */
  private displayValidationError(message: string): void {
    // Clear existing confirmation display
    this.confirmationPanel.list.forEach((child, index) => {
      if (index > 2) {
        child.destroy();
      }
    });

    const errorText = this.scene.add
      .text(0, -100, this.wrapText(message, 30), {
        fontSize: '12px',
        fontFamily: 'Arial',
        color: '#e74c3c',
        align: 'center',
      })
      .setOrigin(0.5);
    this.confirmationPanel.add(errorText);
  }

  /**
   * Confirms the solution (moderator action)
   */
  private async confirmSolution(): Promise<void> {
    if (!this.selectedCandidate || !this.puzzle) return;

    try {
      const response = await fetch(`/api/solution/${this.puzzle.id}/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          solutionPath: this.selectedCandidate.solutionPath.map((move) => move.id),
          moderatorNotes: 'Solution confirmed via detection interface',
        }),
      });

      const data = await response.json();

      if (data.status === 'success') {
        // Show success message
        this.displayConfirmationSuccess();

        // Emit event for puzzle completion
        this.scene.events.emit('puzzle-solved', {
          puzzleId: this.puzzle.id,
          solutionPath: this.selectedCandidate.solutionPath,
        });
      } else {
        console.error('Solution confirmation failed:', data.error);
        this.displayValidationError(data.error.message);
      }
    } catch (error) {
      console.error('Error confirming solution:', error);
      this.displayValidationError('Failed to confirm solution');
    }
  }

  /**
   * Displays confirmation success
   */
  private displayConfirmationSuccess(): void {
    // Clear existing confirmation display
    this.confirmationPanel.list.forEach((child, index) => {
      if (index > 2) {
        child.destroy();
      }
    });

    const successText = this.scene.add
      .text(0, -100, 'Solution Confirmed!\nPuzzle Marked as Solved', {
        fontSize: '14px',
        fontFamily: 'Arial',
        color: '#27ae60',
        align: 'center',
      })
      .setOrigin(0.5);
    this.confirmationPanel.add(successText);

    // Auto-hide after 3 seconds
    this.scene.time.delayedCall(3000, () => {
      this.hide();
    });
  }

  /**
   * Clears all displays
   */
  private clearDisplays(): void {
    [
      this.candidatesPanel,
      this.validationPanel,
      this.confirmationPanel,
      this.solutionPathDisplay,
    ].forEach((panel) => {
      panel.list.forEach((child, index) => {
        if (index > 2) {
          // Keep background, title, and main button
          child.destroy();
        }
      });
    });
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
}
