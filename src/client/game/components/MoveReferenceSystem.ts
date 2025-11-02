import * as Phaser from 'phaser';
import { Move, Branch } from '../../../shared/types/models.js';

export interface MoveReferenceConfig {
  x: number;
  y: number;
  width: number;
  height: number;
  availableMoves: Move[];
  branches: Branch[];
  onMoveSelected?: (moveId: string, move: Move | null) => void;
  onBranchingRequested?: (parentMoveId: string) => void;
}

export interface MoveOption {
  id: string;
  display: string;
  move: Move | null;
  isRoot: boolean;
  branchId?: string;
  depth: number;
}

export class MoveReferenceSystem {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private config: MoveReferenceConfig;

  // UI Elements
  private background!: Phaser.GameObjects.Graphics;
  private titleText!: Phaser.GameObjects.Text;
  private moveList!: Phaser.GameObjects.Container;
  private connectionLines!: Phaser.GameObjects.Graphics;
  private branchingButton!: Phaser.GameObjects.Container;
  private selectedMoveId: string = 'root';
  private moveOptions: MoveOption[] = [];
  private scrollOffset: number = 0;
  private maxVisibleMoves: number = 8;

  // Visual connection elements
  private highlightedConnections: Phaser.GameObjects.Graphics[] = [];

  constructor(scene: Phaser.Scene, config: MoveReferenceConfig) {
    this.scene = scene;
    this.config = config;
    this.container = scene.add.container(config.x, config.y);

    this.createReferenceSystem();
    this.buildMoveOptions();
    this.renderMoveList();
  }

  private createReferenceSystem(): void {
    // Background
    this.background = this.scene.add.graphics();
    this.background.fillStyle(0xffffff);
    this.background.lineStyle(2, 0xcccccc);
    this.background.fillRoundedRect(0, 0, this.config.width, this.config.height, 8);
    this.background.strokeRoundedRect(0, 0, this.config.width, this.config.height, 8);
    this.container.add(this.background);

    // Title
    this.titleText = this.scene.add
      .text(this.config.width / 2, 20, 'Select Move to Respond To', {
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#333333',
      })
      .setOrigin(0.5, 0);
    this.container.add(this.titleText);

    // Move list container
    this.moveList = this.scene.add.container(10, 50);
    this.container.add(this.moveList);

    // Connection lines graphics
    this.connectionLines = this.scene.add.graphics();
    this.container.add(this.connectionLines);

    // Branching button
    this.createBranchingButton();
  }

  private createBranchingButton(): void {
    this.branchingButton = this.scene.add.container(
      this.config.width - 120,
      this.config.height - 40
    );
    this.container.add(this.branchingButton);

    const buttonBg = this.scene.add.graphics();
    buttonBg.fillStyle(0x28a745);
    buttonBg.lineStyle(1, 0x1e7e34);
    buttonBg.fillRoundedRect(0, 0, 110, 30, 4);
    buttonBg.strokeRoundedRect(0, 0, 110, 30, 4);
    this.branchingButton.add(buttonBg);

    const buttonText = this.scene.add
      .text(55, 15, 'Create Branch', {
        fontSize: '12px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.branchingButton.add(buttonText);

    // Make button interactive
    buttonBg.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, 110, 30),
      Phaser.Geom.Rectangle.Contains
    );

    buttonBg.on('pointerdown', () => {
      this.handleBranchingRequest();
    });

    buttonBg.on('pointerover', () => {
      buttonBg.clear();
      buttonBg.fillStyle(0x218838);
      buttonBg.lineStyle(1, 0x1e7e34);
      buttonBg.fillRoundedRect(0, 0, 110, 30, 4);
      buttonBg.strokeRoundedRect(0, 0, 110, 30, 4);
    });

    buttonBg.on('pointerout', () => {
      buttonBg.clear();
      buttonBg.fillStyle(0x28a745);
      buttonBg.lineStyle(1, 0x1e7e34);
      buttonBg.fillRoundedRect(0, 0, 110, 30, 4);
      buttonBg.strokeRoundedRect(0, 0, 110, 30, 4);
    });

    // Initially hidden
    this.branchingButton.setVisible(false);
  }

  private buildMoveOptions(): void {
    this.moveOptions = [];

    // Add root option
    this.moveOptions.push({
      id: 'root',
      display: 'Initial puzzle (start new reasoning chain)',
      move: null,
      isRoot: true,
      depth: 0,
    });

    // Build hierarchical move structure
    const processedMoves = new Set<string>();

    // Process moves by branch
    this.config.branches.forEach((branch) => {
      this.addMovesFromBranch(branch, processedMoves);
    });

    // Add any remaining moves not in branches
    this.config.availableMoves
      .filter((move) => !processedMoves.has(move.id) && move.status === 'accepted')
      .forEach((move) => {
        this.moveOptions.push({
          id: move.id,
          display: this.formatMoveDisplay(move),
          move: move,
          isRoot: false,
          depth: this.calculateMoveDepth(move),
        });
      });

    // Sort by depth and move number
    this.moveOptions.sort((a, b) => {
      if (a.isRoot) return -1;
      if (b.isRoot) return 1;
      if (a.depth !== b.depth) return a.depth - b.depth;
      return (a.move?.moveNumber || 0) - (b.move?.moveNumber || 0);
    });
  }

  private addMovesFromBranch(branch: Branch, processedMoves: Set<string>): void {
    branch.moves
      .filter((move) => move.status === 'accepted' && !processedMoves.has(move.id))
      .forEach((move) => {
        processedMoves.add(move.id);
        this.moveOptions.push({
          id: move.id,
          display: this.formatMoveDisplay(move),
          move: move,
          isRoot: false,
          branchId: branch.id,
          depth: this.calculateMoveDepth(move),
        });
      });
  }

  private formatMoveDisplay(move: Move): string {
    const truncatedClaim =
      move.claim.length > 40 ? move.claim.substring(0, 40) + '...' : move.claim;

    const branchIndicator = move.branchId && move.branchId !== 'main' ? ' [Branch]' : '';
    const statusIndicator = move.status === 'pending' ? ' (Pending)' : '';

    return `Move #${move.moveNumber}: ${truncatedClaim}${branchIndicator}${statusIndicator}`;
  }

  private calculateMoveDepth(move: Move): number {
    if (move.respondsTo === 'root') return 1;

    const parentMove = this.config.availableMoves.find((m) => m.id === move.respondsTo);
    if (!parentMove) return 1;

    return this.calculateMoveDepth(parentMove) + 1;
  }

  private renderMoveList(): void {
    // Clear existing list
    this.moveList.removeAll(true);

    const itemHeight = 35;
    const visibleHeight = this.config.height - 100;
    this.maxVisibleMoves = Math.floor(visibleHeight / itemHeight);

    // Calculate visible range
    const startIndex = this.scrollOffset;
    const endIndex = Math.min(startIndex + this.maxVisibleMoves, this.moveOptions.length);

    // Render visible moves
    for (let i = startIndex; i < endIndex; i++) {
      const option = this.moveOptions[i];
      if (!option) continue; // Skip if option is undefined

      const yPos = (i - startIndex) * itemHeight;
      this.renderMoveOption(option, yPos);
    }

    // Add scroll indicators if needed
    if (this.moveOptions.length > this.maxVisibleMoves) {
      this.addScrollControls();
    }

    // Update connection lines
    this.updateConnectionLines();
  }

  private renderMoveOption(option: MoveOption, yPos: number): void {
    const isSelected = option.id === this.selectedMoveId;
    const itemContainer = this.scene.add.container(0, yPos);
    this.moveList.add(itemContainer);

    // Background
    const bgColor = isSelected ? 0x007bff : 0xf8f9fa;
    const borderColor = isSelected ? 0x0056b3 : 0xe9ecef;

    const bg = this.scene.add.graphics();
    bg.fillStyle(bgColor);
    bg.lineStyle(1, borderColor);
    bg.fillRoundedRect(0, 0, this.config.width - 20, 30, 4);
    bg.strokeRoundedRect(0, 0, this.config.width - 20, 30, 4);
    itemContainer.add(bg);

    // Indentation for depth
    const indentWidth = option.depth * 15;

    // Connection indicator for non-root moves
    if (!option.isRoot) {
      const connector = this.scene.add.graphics();
      connector.lineStyle(1, 0xcccccc);
      connector.beginPath();
      connector.moveTo(indentWidth - 10, 15);
      connector.lineTo(indentWidth, 15);
      connector.strokePath();
      itemContainer.add(connector);
    }

    // Move text
    const textColor = isSelected ? '#ffffff' : '#333333';
    const moveText = this.scene.add
      .text(indentWidth + 10, 15, option.display, {
        fontSize: '11px',
        color: textColor,
        wordWrap: { width: this.config.width - indentWidth - 30 },
      })
      .setOrigin(0, 0.5);
    itemContainer.add(moveText);

    // Branch indicator
    if (option.branchId && option.branchId !== 'main') {
      const branchIndicator = this.scene.add.graphics();
      branchIndicator.fillStyle(0xffc107);
      branchIndicator.fillCircle(this.config.width - 35, 15, 4);
      itemContainer.add(branchIndicator);
    }

    // Make interactive
    bg.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, this.config.width - 20, 30),
      Phaser.Geom.Rectangle.Contains
    );

    bg.on('pointerdown', () => {
      this.selectMove(option.id);
    });

    bg.on('pointerover', () => {
      if (!isSelected) {
        bg.clear();
        bg.fillStyle(0xe9ecef);
        bg.lineStyle(1, 0xcccccc);
        bg.fillRoundedRect(0, 0, this.config.width - 20, 30, 4);
        bg.strokeRoundedRect(0, 0, this.config.width - 20, 30, 4);
      }
    });

    bg.on('pointerout', () => {
      if (!isSelected) {
        bg.clear();
        bg.fillStyle(0xf8f9fa);
        bg.lineStyle(1, 0xe9ecef);
        bg.fillRoundedRect(0, 0, this.config.width - 20, 30, 4);
        bg.strokeRoundedRect(0, 0, this.config.width - 20, 30, 4);
      }
    });
  }

  private addScrollControls(): void {
    const canScrollUp = this.scrollOffset > 0;
    const canScrollDown = this.scrollOffset + this.maxVisibleMoves < this.moveOptions.length;

    // Up arrow
    if (canScrollUp) {
      const upArrow = this.scene.add
        .text(this.config.width - 20, 10, '▲', { fontSize: '12px', color: '#007bff' })
        .setOrigin(0.5)
        .setInteractive()
        .on('pointerdown', () => {
          this.scrollOffset = Math.max(0, this.scrollOffset - 1);
          this.renderMoveList();
        });
      this.moveList.add(upArrow);
    }

    // Down arrow
    if (canScrollDown) {
      const downArrow = this.scene.add
        .text(this.config.width - 20, this.config.height - 60, '▼', {
          fontSize: '12px',
          color: '#007bff',
        })
        .setOrigin(0.5)
        .setInteractive()
        .on('pointerdown', () => {
          this.scrollOffset = Math.min(
            this.moveOptions.length - this.maxVisibleMoves,
            this.scrollOffset + 1
          );
          this.renderMoveList();
        });
      this.moveList.add(downArrow);
    }
  }

  private updateConnectionLines(): void {
    this.connectionLines.clear();

    if (this.selectedMoveId === 'root') return;

    const selectedMove = this.config.availableMoves.find((m) => m.id === this.selectedMoveId);
    if (!selectedMove) return;

    // Draw connection line to parent move
    this.drawConnectionToParent(selectedMove);

    // Highlight the connection path
    this.highlightConnectionPath(selectedMove);
  }

  private drawConnectionToParent(move: Move): void {
    if (move.respondsTo === 'root') return;

    const parentMove = this.config.availableMoves.find((m) => m.id === move.respondsTo);
    if (!parentMove) return;

    // Find positions of moves in the list
    const moveIndex = this.moveOptions.findIndex((opt) => opt.id === move.id);
    const parentIndex = this.moveOptions.findIndex((opt) => opt.id === parentMove.id);

    if (moveIndex === -1 || parentIndex === -1) return;

    // Calculate visual positions
    const itemHeight = 35;
    const moveY = (moveIndex - this.scrollOffset) * itemHeight + 15;
    const parentY = (parentIndex - this.scrollOffset) * itemHeight + 15;

    // Only draw if both are visible
    if (
      moveY >= 0 &&
      moveY < this.maxVisibleMoves * itemHeight &&
      parentY >= 0 &&
      parentY < this.maxVisibleMoves * itemHeight
    ) {
      this.connectionLines.lineStyle(2, 0x007bff, 0.7);
      this.connectionLines.beginPath();
      this.connectionLines.moveTo(10, parentY + 50);
      this.connectionLines.lineTo(30, parentY + 50);
      this.connectionLines.lineTo(30, moveY + 50);
      this.connectionLines.lineTo(50, moveY + 50);
      this.connectionLines.strokePath();
    }
  }

  private highlightConnectionPath(move: Move): void {
    // Clear existing highlights
    this.highlightedConnections.forEach((line) => line.destroy());
    this.highlightedConnections = [];

    // Build path to root
    const path = this.buildPathToRoot(move);

    // Highlight each connection in the path
    for (let i = 0; i < path.length - 1; i++) {
      const currentMove = path[i];
      const parentMove = path[i + 1];

      if (!currentMove) continue; // Skip if currentMove is undefined

      const highlight = this.scene.add.graphics();
      highlight.lineStyle(3, 0xffc107, 0.8);

      // Draw highlight line (simplified for this example)
      const currentIndex = this.moveOptions.findIndex((opt) => opt.id === currentMove.id);
      const parentIndex = this.moveOptions.findIndex(
        (opt) => opt.id === (parentMove?.id || 'root')
      );

      if (currentIndex !== -1 && parentIndex !== -1) {
        const itemHeight = 35;
        const currentY = (currentIndex - this.scrollOffset) * itemHeight + 15;
        const parentY = (parentIndex - this.scrollOffset) * itemHeight + 15;

        highlight.beginPath();
        highlight.moveTo(5, parentY + 50);
        highlight.lineTo(5, currentY + 50);
        highlight.strokePath();
      }

      this.container.add(highlight);
      this.highlightedConnections.push(highlight);
    }
  }

  private buildPathToRoot(move: Move): Move[] {
    const path: Move[] = [move];
    let current = move;

    while (current.respondsTo !== 'root') {
      const parent = this.config.availableMoves.find((m) => m.id === current.respondsTo);
      if (!parent) break;

      path.push(parent);
      current = parent;
    }

    return path;
  }

  private selectMove(moveId: string): void {
    this.selectedMoveId = moveId;

    // Show/hide branching button based on selection
    const selectedMove = this.config.availableMoves.find((m) => m.id === moveId);
    const canBranch = selectedMove && selectedMove.status === 'accepted';
    this.branchingButton.setVisible(canBranch || false);

    // Re-render to update selection
    this.renderMoveList();

    // Notify parent component
    if (this.config.onMoveSelected) {
      this.config.onMoveSelected(moveId, selectedMove || null);
    }
  }

  private handleBranchingRequest(): void {
    if (this.selectedMoveId !== 'root' && this.config.onBranchingRequested) {
      this.config.onBranchingRequested(this.selectedMoveId);
    }
  }

  // Public methods
  public updateMoves(moves: Move[], branches: Branch[]): void {
    this.config.availableMoves = moves;
    this.config.branches = branches;
    this.buildMoveOptions();
    this.renderMoveList();
  }

  public getSelectedMoveId(): string {
    return this.selectedMoveId;
  }

  public getSelectedMove(): Move | null {
    if (this.selectedMoveId === 'root') return null;
    return this.config.availableMoves.find((m) => m.id === this.selectedMoveId) || null;
  }

  public selectMoveById(moveId: string): void {
    if (this.moveOptions.some((opt) => opt.id === moveId)) {
      this.selectMove(moveId);
    }
  }

  public setVisible(visible: boolean): void {
    this.container.setVisible(visible);
  }

  public destroy(): void {
    // Clean up highlights
    this.highlightedConnections.forEach((line) => line.destroy());
    this.highlightedConnections = [];

    // Destroy container
    this.container.destroy();
  }
}
