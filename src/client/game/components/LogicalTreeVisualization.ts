import * as Phaser from 'phaser';
import { LogicalTreeNode, Move, Branch } from '../../../shared/types/index.js';

interface TreeNodeVisual {
  node: LogicalTreeNode;
  graphics: Phaser.GameObjects.Graphics;
  text: Phaser.GameObjects.Text;
  statusIcon: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface TreeVisualizationConfig {
  nodeWidth: number;
  nodeHeight: number;
  horizontalSpacing: number;
  verticalSpacing: number;
  colors: {
    accepted: number;
    pending: number;
    rejected: number;
    challenged: number;
    selected: number;
    background: number;
    text: number;
    connection: number;
  };
}

export class LogicalTreeVisualization {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private treeNodes: TreeNodeVisual[] = [];
  private connections: Phaser.GameObjects.Graphics[] = [];
  private selectedNode: TreeNodeVisual | null = null;
  private config: TreeVisualizationConfig;
  private scrollContainer: Phaser.GameObjects.Container;
  private maskGraphics: Phaser.GameObjects.Graphics;
  private isDragging: boolean = false;
  private dragStartX: number = 0;
  private dragStartY: number = 0;
  private onNodeSelected?: (node: LogicalTreeNode) => void;
  private onBranchSelected?: (branchId: string) => void;

  constructor(scene: Phaser.Scene, x: number, y: number, width: number, height: number) {
    this.scene = scene;

    this.config = {
      nodeWidth: 200,
      nodeHeight: 80,
      horizontalSpacing: 50,
      verticalSpacing: 100,
      colors: {
        accepted: 0x4caf50, // Green
        pending: 0xffc107, // Amber
        rejected: 0xf44336, // Red
        challenged: 0xff9800, // Orange
        selected: 0x2196f3, // Blue
        background: 0xffffff, // White
        text: 0x000000, // Black
        connection: 0x666666, // Gray
      },
    };

    // Create main container
    this.container = scene.add.container(x, y);

    // Create scrollable container for the tree
    this.scrollContainer = scene.add.container(0, 0);
    this.container.add(this.scrollContainer);

    // Create mask for clipping
    this.maskGraphics = scene.add.graphics();
    this.maskGraphics.fillStyle(0xffffff);
    this.maskGraphics.fillRect(x, y, width, height);

    const mask = this.maskGraphics.createGeometryMask();
    this.scrollContainer.setMask(mask);

    this.setupInteractions(width, height);
  }

  private setupInteractions(width: number, height: number): void {
    // Create invisible interactive area for dragging
    const interactiveArea = this.scene.add.rectangle(0, 0, width, height, 0x000000, 0);
    interactiveArea.setInteractive({ draggable: true });
    this.container.add(interactiveArea);

    // Handle dragging for panning
    interactiveArea.on('dragstart', (pointer: Phaser.Input.Pointer) => {
      this.isDragging = true;
      this.dragStartX = pointer.x;
      this.dragStartY = pointer.y;
    });

    interactiveArea.on('drag', (pointer: Phaser.Input.Pointer) => {
      if (this.isDragging) {
        const deltaX = pointer.x - this.dragStartX;
        const deltaY = pointer.y - this.dragStartY;

        this.scrollContainer.x += deltaX;
        this.scrollContainer.y += deltaY;

        this.dragStartX = pointer.x;
        this.dragStartY = pointer.y;
      }
    });

    interactiveArea.on('dragend', () => {
      this.isDragging = false;
    });

    // Handle zoom with mouse wheel
    this.scene.input.on(
      'wheel',
      (
        pointer: Phaser.Input.Pointer,
        _gameObjects: Phaser.GameObjects.GameObject[],
        _deltaX: number,
        deltaY: number
      ) => {
        if (this.container.getBounds().contains(pointer.x, pointer.y)) {
          const zoomFactor = deltaY > 0 ? 0.9 : 1.1;
          const newScale = Phaser.Math.Clamp(this.scrollContainer.scale * zoomFactor, 0.3, 2.0);
          this.scrollContainer.setScale(newScale);
        }
      }
    );
  }

  public setTree(treeNodes: LogicalTreeNode[], _branches: Branch[]): void {
    this.clearTree();

    if (treeNodes.length === 0) {
      this.showEmptyState();
      return;
    }

    // Calculate positions for all nodes
    const positions = this.calculateNodePositions(treeNodes);

    // Create visual nodes
    this.createTreeNodes(treeNodes, positions);

    // Draw connections between nodes
    this.drawConnections(treeNodes, positions);

    // Center the tree view
    this.centerTree();
  }

  private calculateNodePositions(
    treeNodes: LogicalTreeNode[]
  ): Map<string, { x: number; y: number }> {
    const positions = new Map<string, { x: number; y: number }>();
    const levelWidths = new Map<number, number>();

    // Calculate how many nodes are at each depth level
    treeNodes.forEach((node) => {
      const currentWidth = levelWidths.get(node.depth) || 0;
      levelWidths.set(node.depth, currentWidth + 1);
    });

    // Position nodes by depth level
    const levelCounters = new Map<number, number>();

    treeNodes.forEach((node) => {
      const depth = node.depth;
      const levelCount = levelWidths.get(depth) || 1;
      const currentIndex = levelCounters.get(depth) || 0;
      levelCounters.set(depth, currentIndex + 1);

      const totalWidth = levelCount * (this.config.nodeWidth + this.config.horizontalSpacing);
      const startX = -totalWidth / 2;
      const x =
        startX +
        currentIndex * (this.config.nodeWidth + this.config.horizontalSpacing) +
        this.config.nodeWidth / 2;
      const y = depth * (this.config.nodeHeight + this.config.verticalSpacing);

      positions.set(node.moveId, { x, y });
    });

    return positions;
  }

  private createTreeNodes(
    treeNodes: LogicalTreeNode[],
    positions: Map<string, { x: number; y: number }>
  ): void {
    treeNodes.forEach((node) => {
      const pos = positions.get(node.moveId);
      if (!pos) return;

      const visual = this.createNodeVisual(node, pos.x, pos.y);
      this.treeNodes.push(visual);
      this.scrollContainer.add([visual.graphics, visual.text, visual.statusIcon]);
    });
  }

  private createNodeVisual(node: LogicalTreeNode, x: number, y: number): TreeNodeVisual {
    const move = node.move;

    // Create background graphics
    const graphics = this.scene.add.graphics();
    const statusColor = this.getStatusColor(move.status);

    graphics.fillStyle(this.config.colors.background);
    graphics.lineStyle(3, statusColor);
    graphics.fillRoundedRect(
      x - this.config.nodeWidth / 2,
      y - this.config.nodeHeight / 2,
      this.config.nodeWidth,
      this.config.nodeHeight,
      8
    );
    graphics.strokeRoundedRect(
      x - this.config.nodeWidth / 2,
      y - this.config.nodeHeight / 2,
      this.config.nodeWidth,
      this.config.nodeHeight,
      8
    );

    // Create text content
    const text = this.scene.add.text(x, y, this.formatMoveText(move), {
      fontSize: '12px',
      color: '#000000',
      align: 'center',
      wordWrap: { width: this.config.nodeWidth - 20 },
    });
    text.setOrigin(0.5);

    // Create status icon
    const statusIcon = this.scene.add.graphics();
    this.drawStatusIcon(
      statusIcon,
      x + this.config.nodeWidth / 2 - 15,
      y - this.config.nodeHeight / 2 + 15,
      move.status
    );

    // Make node interactive
    graphics.setInteractive(
      new Phaser.Geom.Rectangle(
        x - this.config.nodeWidth / 2,
        y - this.config.nodeHeight / 2,
        this.config.nodeWidth,
        this.config.nodeHeight
      ),
      Phaser.Geom.Rectangle.Contains
    );

    graphics.on('pointerdown', () => {
      this.selectNode(node);
    });

    graphics.on('pointerover', () => {
      graphics.alpha = 0.8;
    });

    graphics.on('pointerout', () => {
      graphics.alpha = 1.0;
    });

    return {
      node,
      graphics,
      text,
      statusIcon,
      x,
      y,
      width: this.config.nodeWidth,
      height: this.config.nodeHeight,
    };
  }

  private drawStatusIcon(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    status: string
  ): void {
    const size = 10;
    graphics.fillStyle(this.getStatusColor(status));

    switch (status) {
      case 'accepted':
        // Checkmark
        graphics.fillCircle(x, y, size);
        graphics.lineStyle(2, 0xffffff);
        graphics.beginPath();
        graphics.moveTo(x - 4, y);
        graphics.lineTo(x - 1, y + 3);
        graphics.lineTo(x + 4, y - 2);
        graphics.strokePath();
        break;
      case 'pending':
        // Clock
        graphics.fillCircle(x, y, size);
        graphics.lineStyle(2, 0xffffff);
        graphics.beginPath();
        graphics.moveTo(x, y);
        graphics.lineTo(x, y - 4);
        graphics.lineTo(x + 3, y - 1);
        graphics.strokePath();
        break;
      case 'rejected':
        // X mark
        graphics.fillCircle(x, y, size);
        graphics.lineStyle(2, 0xffffff);
        graphics.beginPath();
        graphics.moveTo(x - 3, y - 3);
        graphics.lineTo(x + 3, y + 3);
        graphics.moveTo(x + 3, y - 3);
        graphics.lineTo(x - 3, y + 3);
        graphics.strokePath();
        break;
      case 'challenged':
        // Warning triangle
        graphics.fillTriangle(x, y - size, x - size, y + size, x + size, y + size);
        graphics.lineStyle(2, 0xffffff);
        graphics.beginPath();
        graphics.moveTo(x, y - 2);
        graphics.lineTo(x, y + 2);
        graphics.strokePath();
        graphics.fillCircle(x, y + 5, 1);
        break;
    }
  }

  private drawConnections(
    treeNodes: LogicalTreeNode[],
    positions: Map<string, { x: number; y: number }>
  ): void {
    treeNodes.forEach((node) => {
      if (node.move.respondsTo !== 'root') {
        const parentPos = positions.get(node.move.respondsTo);
        const childPos = positions.get(node.moveId);

        if (parentPos && childPos) {
          const connection = this.scene.add.graphics();
          connection.lineStyle(2, this.config.colors.connection);

          // Draw straight connection (simplified for compatibility)
          connection.beginPath();
          connection.moveTo(parentPos.x, parentPos.y + this.config.nodeHeight / 2);
          connection.lineTo(childPos.x, childPos.y - this.config.nodeHeight / 2);
          connection.strokePath();

          // Add arrow at the end
          this.drawArrow(
            connection,
            childPos.x,
            childPos.y - this.config.nodeHeight / 2,
            Math.PI / 2
          );

          this.connections.push(connection);
          this.scrollContainer.add(connection);
        }
      }
    });
  }

  private drawArrow(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    angle: number
  ): void {
    const arrowSize = 8;
    graphics.fillStyle(this.config.colors.connection);
    graphics.beginPath();
    graphics.moveTo(x, y);
    graphics.lineTo(
      x - arrowSize * Math.cos(angle - Math.PI / 6),
      y - arrowSize * Math.sin(angle - Math.PI / 6)
    );
    graphics.lineTo(
      x - arrowSize * Math.cos(angle + Math.PI / 6),
      y - arrowSize * Math.sin(angle + Math.PI / 6)
    );
    graphics.closePath();
    graphics.fillPath();
  }

  private selectNode(node: LogicalTreeNode): void {
    // Clear previous selection
    if (this.selectedNode) {
      this.selectedNode.graphics.lineStyle(
        3,
        this.getStatusColor(this.selectedNode.node.move.status)
      );
      this.selectedNode.graphics.strokeRoundedRect(
        this.selectedNode.x - this.config.nodeWidth / 2,
        this.selectedNode.y - this.config.nodeHeight / 2,
        this.config.nodeWidth,
        this.config.nodeHeight,
        8
      );
    }

    // Select new node
    const visual = this.treeNodes.find((v) => v.node.moveId === node.moveId);
    if (visual) {
      this.selectedNode = visual;
      visual.graphics.lineStyle(4, this.config.colors.selected);
      visual.graphics.strokeRoundedRect(
        visual.x - this.config.nodeWidth / 2,
        visual.y - this.config.nodeHeight / 2,
        this.config.nodeWidth,
        this.config.nodeHeight,
        8
      );

      // Trigger callback
      if (this.onNodeSelected) {
        this.onNodeSelected(node);
      }

      // If node has a branch, trigger branch selection
      if (node.branchId && this.onBranchSelected) {
        this.onBranchSelected(node.branchId);
      }
    }
  }

  private getStatusColor(status: string): number {
    switch (status) {
      case 'accepted':
        return this.config.colors.accepted;
      case 'pending':
        return this.config.colors.pending;
      case 'rejected':
        return this.config.colors.rejected;
      case 'challenged':
        return this.config.colors.challenged;
      default:
        return this.config.colors.pending;
    }
  }

  private formatMoveText(move: Move): string {
    const maxLength = 50;
    let text = `Move ${move.moveNumber}\n${move.claim}`;

    if (text.length > maxLength) {
      text = text.substring(0, maxLength - 3) + '...';
    }

    return text;
  }

  private centerTree(): void {
    if (this.treeNodes.length === 0) return;

    const bounds = this.getTreeBounds();
    const centerX = -bounds.centerX;
    const centerY = -bounds.centerY;

    this.scrollContainer.setPosition(centerX, centerY);
  }

  private getTreeBounds(): {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    centerX: number;
    centerY: number;
  } {
    if (this.treeNodes.length === 0) {
      return { minX: 0, maxX: 0, minY: 0, maxY: 0, centerX: 0, centerY: 0 };
    }

    const firstNode = this.treeNodes[0];
    if (!firstNode) {
      return { minX: 0, maxX: 0, minY: 0, maxY: 0, centerX: 0, centerY: 0 };
    }

    let minX = firstNode.x;
    let maxX = firstNode.x;
    let minY = firstNode.y;
    let maxY = firstNode.y;

    this.treeNodes.forEach((node) => {
      minX = Math.min(minX, node.x - node.width / 2);
      maxX = Math.max(maxX, node.x + node.width / 2);
      minY = Math.min(minY, node.y - node.height / 2);
      maxY = Math.max(maxY, node.y + node.height / 2);
    });

    return {
      minX,
      maxX,
      minY,
      maxY,
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
    };
  }

  private clearTree(): void {
    this.treeNodes.forEach((visual) => {
      visual.graphics.destroy();
      visual.text.destroy();
      visual.statusIcon.destroy();
    });
    this.treeNodes = [];

    this.connections.forEach((connection) => {
      connection.destroy();
    });
    this.connections = [];

    this.selectedNode = null;
  }

  private showEmptyState(): void {
    const emptyText = this.scene.add.text(
      0,
      0,
      'No moves yet.\nStart by submitting the first logical step!',
      {
        fontSize: '18px',
        color: '#666666',
        align: 'center',
      }
    );
    emptyText.setOrigin(0.5);
    this.scrollContainer.add(emptyText);
  }

  // Public methods for external control
  public onNodeSelect(callback: (node: LogicalTreeNode) => void): void {
    this.onNodeSelected = callback;
  }

  public onBranchSelect(callback: (branchId: string) => void): void {
    this.onBranchSelected = callback;
  }

  public getSelectedNode(): LogicalTreeNode | null {
    return this.selectedNode?.node || null;
  }

  public selectNodeById(moveId: string): void {
    const visual = this.treeNodes.find((v) => v.node.moveId === moveId);
    if (visual) {
      this.selectNode(visual.node);
    }
  }

  public highlightBranch(branchId: string): void {
    this.treeNodes.forEach((visual) => {
      if (visual.node.branchId === branchId) {
        visual.graphics.alpha = 0.7; // Highlight with transparency
      } else {
        visual.graphics.alpha = 1.0; // Normal opacity
      }
    });
  }

  public highlightNode(
    moveId: string,
    highlightType: 'accepted' | 'rejected' | 'pending' = 'accepted'
  ): void {
    const visual = this.treeNodes.find((v) => v.node.moveId === moveId);
    if (!visual) return;

    // Get highlight color based on type
    let highlightColor: number;
    switch (highlightType) {
      case 'accepted':
        highlightColor = 0x4caf50; // Green
        break;
      case 'rejected':
        highlightColor = 0xf44336; // Red
        break;
      case 'pending':
        highlightColor = 0xffc107; // Amber
        break;
    }

    // Create a temporary highlight effect
    const originalAlpha = visual.graphics.alpha;
    visual.graphics.alpha = 0.3;

    // Create a pulsing highlight effect
    this.scene.tweens.add({
      targets: visual.graphics,
      alpha: 1,
      duration: 300,
      yoyo: true,
      repeat: 2,
      ease: 'Power2.easeInOut',
      onComplete: () => {
        visual.graphics.alpha = originalAlpha;

        // Update the border color to reflect the new status
        visual.graphics.clear();
        visual.graphics.fillStyle(this.config.colors.background);
        visual.graphics.lineStyle(3, this.getStatusColor(visual.node.move.status));
        visual.graphics.fillRoundedRect(
          visual.x - this.config.nodeWidth / 2,
          visual.y - this.config.nodeHeight / 2,
          this.config.nodeWidth,
          this.config.nodeHeight,
          8
        );
        visual.graphics.strokeRoundedRect(
          visual.x - this.config.nodeWidth / 2,
          visual.y - this.config.nodeHeight / 2,
          this.config.nodeWidth,
          this.config.nodeHeight,
          8
        );
      },
    });

    // Also create a brief color flash
    const flashGraphics = this.scene.add.graphics();
    flashGraphics.fillStyle(highlightColor, 0.5);
    flashGraphics.fillRoundedRect(
      visual.x - this.config.nodeWidth / 2,
      visual.y - this.config.nodeHeight / 2,
      this.config.nodeWidth,
      this.config.nodeHeight,
      8
    );
    this.scrollContainer.add(flashGraphics);

    this.scene.tweens.add({
      targets: flashGraphics,
      alpha: 0,
      duration: 800,
      ease: 'Power2.easeOut',
      onComplete: () => {
        flashGraphics.destroy();
      },
    });
  }

  public resetView(): void {
    this.scrollContainer.setPosition(0, 0);
    this.scrollContainer.setScale(1);
    this.centerTree();
  }

  public highlightSolutionPath(solutionPath: Move[]): void {
    // Clear any existing highlights
    this.clearHighlights();

    // Create solution path IDs for quick lookup
    const solutionMoveIds = new Set(solutionPath.map((move) => move.id));

    // Highlight nodes in the solution path
    this.treeNodes.forEach((nodeVisual) => {
      if (solutionMoveIds.has(nodeVisual.node.moveId)) {
        // Highlight this node as part of solution
        nodeVisual.graphics.clear();
        nodeVisual.graphics.fillStyle(0xf1c40f, 0.9); // Gold color for solution
        nodeVisual.graphics.lineStyle(3, 0xe67e22); // Orange border
        nodeVisual.graphics.fillRoundedRect(
          nodeVisual.x - nodeVisual.width / 2,
          nodeVisual.y - nodeVisual.height / 2,
          nodeVisual.width,
          nodeVisual.height,
          8
        );
        nodeVisual.graphics.strokeRoundedRect(
          nodeVisual.x - nodeVisual.width / 2,
          nodeVisual.y - nodeVisual.height / 2,
          nodeVisual.width,
          nodeVisual.height,
          8
        );

        // Add solution indicator
        const solutionIcon = this.scene.add.graphics();
        solutionIcon.fillStyle(0xe67e22);
        solutionIcon.fillCircle(
          nodeVisual.x + nodeVisual.width / 2 - 10,
          nodeVisual.y - nodeVisual.height / 2 + 10,
          6
        );

        const checkmark = this.scene.add
          .text(
            nodeVisual.x + nodeVisual.width / 2 - 10,
            nodeVisual.y - nodeVisual.height / 2 + 10,
            '✓',
            {
              fontSize: '10px',
              color: '#ffffff',
              fontStyle: 'bold',
            }
          )
          .setOrigin(0.5);

        this.scrollContainer.add([solutionIcon, checkmark]);

        // Animate the highlight
        this.scene.tweens.add({
          targets: nodeVisual.graphics,
          alpha: { from: 0.7, to: 1 },
          duration: 300,
          yoyo: true,
          repeat: 2,
        });
      }
    });

    // Highlight connections in the solution path
    this.highlightSolutionConnections(solutionPath);
  }

  private highlightSolutionConnections(solutionPath: Move[]): void {
    // Create a map of move connections in the solution path
    const connectionMap = new Map<string, string>();

    for (let i = 1; i < solutionPath.length; i++) {
      const currentMove = solutionPath[i];
      const parentMove = solutionPath[i - 1];
      if (currentMove.respondsTo === parentMove.id) {
        connectionMap.set(parentMove.id, currentMove.id);
      }
    }

    // Find and highlight the connections
    this.treeNodes.forEach((nodeVisual) => {
      const targetMoveId = connectionMap.get(nodeVisual.node.moveId);
      if (targetMoveId) {
        const targetNode = this.treeNodes.find((n) => n.node.moveId === targetMoveId);
        if (targetNode) {
          // Create highlighted connection line
          const connectionLine = this.scene.add.graphics();
          connectionLine.lineStyle(4, 0xf1c40f, 0.8); // Gold color
          connectionLine.beginPath();
          connectionLine.moveTo(nodeVisual.x, nodeVisual.y + nodeVisual.height / 2);
          connectionLine.lineTo(targetNode.x, targetNode.y - targetNode.height / 2);
          connectionLine.strokePath();

          this.scrollContainer.add(connectionLine);

          // Animate the connection
          this.scene.tweens.add({
            targets: connectionLine,
            alpha: { from: 0.5, to: 0.9 },
            duration: 400,
            yoyo: true,
            repeat: 1,
          });
        }
      }
    });
  }

  private clearHighlights(): void {
    // Remove any existing highlight graphics
    this.scrollContainer.list.forEach((child) => {
      if (child instanceof Phaser.GameObjects.Graphics && child !== this.maskGraphics) {
        // Check if this is a highlight graphic (not a node graphic)
        const isNodeGraphic = this.treeNodes.some((node) => node.graphics === child);
        if (!isNodeGraphic) {
          child.destroy();
        }
      }
    });
  }

  public destroy(): void {
    this.clearTree();
    this.maskGraphics.destroy();
    this.container.destroy();
  }
}
