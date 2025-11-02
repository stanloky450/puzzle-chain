# Game Components

## LogicalTreeVisualization Component

### Overview

The `LogicalTreeVisualization` component provides an interactive tree visualization for displaying the logical progression of moves in the collaborative logic puzzle game. It shows the branching structure of reasoning paths and allows users to navigate between different logical branches.

## RealTimeStateManager Component

### Overview

The `RealTimeStateManager` component handles real-time updates for puzzle state changes, providing automatic refresh capabilities, polling mechanisms, and notification systems for collaborative puzzle solving.

## PuzzleConfigurationInterface Component

### Overview

The `PuzzleConfigurationInterface` component provides a comprehensive interface for moderators to configure puzzle settings including voting thresholds, timing rules, and branching permissions. It includes moderator-only access controls and real-time validation.

## PuzzleManagementInterface Component

### Overview

The `PuzzleManagementInterface` component is a comprehensive management dashboard for moderators that integrates configuration controls with puzzle overview, status management, and administrative tools.

## Features

### Interactive Tree Component

- **Visual Node Representation**: Each move is displayed as a rounded rectangle with status-specific coloring
- **Status Indicators**: Visual icons show move status (accepted ✓, pending ⏰, rejected ✗, challenged ⚠️)
- **Hierarchical Layout**: Moves are arranged by logical depth with clear parent-child relationships
- **Connection Lines**: Visual connections show the logical flow between moves

### Visual Indicators for Move Status

- **Accepted Moves**: Green border with checkmark icon
- **Pending Moves**: Amber border with clock icon
- **Rejected Moves**: Red border with X mark icon
- **Challenged Moves**: Orange border with warning triangle icon
- **Selected Move**: Blue border highlight

### Branch Navigation and Selection

- **Branch Highlighting**: Visual emphasis for moves in selected branches
- **Interactive Selection**: Click on moves to select and view details
- **Branch Switching**: Navigate between alternative reasoning paths
- **Pan and Zoom**: Mouse drag to pan, scroll wheel to zoom

## Usage

```typescript
import { LogicalTreeVisualization } from './LogicalTreeVisualization.js';

// Create the visualization component
const treeViz = new LogicalTreeVisualization(
  scene, // Phaser scene
  x, // X position
  y, // Y position
  width, // Width of visualization area
  height // Height of visualization area
);

// Set tree data
treeViz.setTree(treeNodes, branches);

// Set up event handlers
treeViz.onNodeSelect((node) => {
  console.log('Selected move:', node.move.claim);
});

treeViz.onBranchSelect((branchId) => {
  console.log('Selected branch:', branchId);
});

// Control methods
treeViz.selectNodeById('move123');
treeViz.highlightBranch('branch456');
treeViz.resetView();
```

## Integration

The component is integrated into the `PuzzleGame` scene and works with the following data structures:

- `LogicalTreeNode`: Represents a move in the logical tree
- `Move`: Contains move details (claim, reason, status, votes)
- `Branch`: Represents alternative reasoning paths

## Real-Time State Updates Features

### Polling Mechanism

- **Configurable Intervals**: Customizable polling frequency (default: 5 seconds)
- **Automatic State Sync**: Continuously checks for puzzle state changes
- **Error Recovery**: Retry logic with exponential backoff for failed requests
- **Connection Status**: Visual indicators for connection health

### Automatic Refresh System

- **Move Acceptance Detection**: Automatically detects when moves are accepted
- **State Synchronization**: Updates tree visualization when state changes
- **Visual Feedback**: Highlights newly accepted or rejected moves
- **Branch Updates**: Refreshes branch structure when new paths are created

### Notification System

- **Move Notifications**: Alerts for accepted/rejected moves
- **Puzzle Completion**: Special celebration notifications when puzzles are solved
- **Visual Animations**: Smooth fade-in/out animations for notifications
- **Auto-dismiss**: Notifications automatically disappear after timeout
- **Manual Dismiss**: Click to close notifications early

### Integration with PuzzleGame Scene

- **Status Indicator**: Real-time connection status display
- **Manual Refresh**: Force refresh button for immediate updates
- **Event-Driven Updates**: Responds to state changes with visual updates
- **Resource Cleanup**: Proper cleanup when scene is destroyed

## Usage Examples

### RealTimeStateManager

```typescript
import { RealTimeStateManager } from './RealTimeStateManager.js';

// Create state manager
const stateManager = new RealTimeStateManager({
  puzzleId: 'puzzle-123',
  pollingInterval: 5000, // 5 seconds
  maxRetries: 3,
  retryDelay: 2000, // 2 seconds
  enableNotifications: true,
});

// Set up event listeners
stateManager.addEventListener('move_accepted', (event) => {
  console.log('Moves accepted:', event.data.affectedMoves);
  // Update UI to highlight accepted moves
});

stateManager.addEventListener('puzzle_solved', (event) => {
  console.log('Puzzle solved!');
  // Show celebration and stop polling
});

// Start real-time updates
stateManager.startPolling();

// Force refresh
stateManager.forceRefresh();

// Clean up
stateManager.destroy();
```

### PuzzleGame Integration

```typescript
// In PuzzleGame scene
public loadPuzzle(puzzleId: string): void {
  this.currentPuzzleId = puzzleId;

  // Initialize real-time state management
  this.initializeStateManager(this.currentPuzzleId);

  // Load initial puzzle data
  this.loadSamplePuzzle();
}

private handleMoveAccepted(event: StateUpdateEvent): void {
  // Show success notification
  this.showNotification('Move accepted!', 'success');

  // Highlight accepted moves in tree
  event.data.affectedMoves?.forEach(move => {
    this.treeVisualization.highlightNode(move.id, 'accepted');
  });
}
```

## Puzzle Configuration Interface Features

### Voting Threshold Controls

- **Upvote Threshold Settings**: Configure how many upvotes moves need for acceptance (1-100)
- **Quick Presets**: Pre-configured settings for small (3), medium (10), and large (25) communities
- **Real-time Validation**: Input validation with immediate feedback and error messages
- **Community Size Guidance**: Recommendations based on community size

### Timing Settings

- **Time Window Configuration**: Set time-based acceptance rules (1-168 hours)
- **Flexible Timing**: Support for various community activity levels
- **Time Presets**: Quick options for 1 day, 2 days, 3 days, and 1 week
- **Activity-based Recommendations**: Guidance for active vs. slower communities

### Branching Permission Controls

- **Branching Toggle**: Enable/disable alternative reasoning paths
- **Visual Feedback**: Dynamic information display when branching is enabled
- **Impact Explanation**: Clear description of branching effects on gameplay
- **Complexity Management**: Help moderators understand branching implications

### Moderator Access Controls

- **Permission Validation**: Strict moderator-only access enforcement
- **Access Denied Interface**: User-friendly messaging for non-moderators
- **Permission Granularity**: Support for different levels of moderator permissions
- **Security Integration**: Integration with Reddit's moderator system

## Puzzle Management Interface Features

### Comprehensive Dashboard

- **Tabbed Interface**: Organized sections for Overview, Configuration, and Status Controls
- **Puzzle Overview**: Complete puzzle information display with key metrics
- **Real-time Data**: Live updates of puzzle status and configuration
- **Mobile Responsive**: Optimized for both desktop and mobile moderators

### Status Management

- **Status Controls**: Change puzzle status (active/solved/abandoned)
- **Visual Status Indicators**: Clear status badges and descriptions
- **Danger Zone**: Protected actions for irreversible operations
- **Confirmation Dialogs**: Safety measures for destructive actions

### Quick Actions

- **Data Export**: JSON export of complete puzzle data
- **Refresh Controls**: Manual data refresh capabilities
- **Navigation Tools**: Quick access to puzzle viewing
- **Batch Operations**: Efficient management of multiple puzzles

### Integration Features

- **Configuration Integration**: Seamless integration with configuration interface
- **Event Callbacks**: Real-time updates to parent components
- **State Synchronization**: Automatic UI updates when data changes
- **Error Handling**: Comprehensive error management and user feedback

## Usage Examples

### PuzzleConfigurationInterface

```typescript
import { PuzzleConfigurationInterface } from './PuzzleConfigurationInterface.js';
import { getModeratorAccess } from '../utils/ModeratorAccess.js';

// Initialize moderator access
const moderatorAccess = getModeratorAccess();
await moderatorAccess.initialize();

// Create configuration interface
const configInterface = new PuzzleConfigurationInterface(
  container,
  puzzle,
  moderatorAccess.canConfigurePuzzles(),
  (updatedPuzzle) => {
    console.log('Puzzle configuration updated:', updatedPuzzle);
    // Handle puzzle updates
  }
);

// Update puzzle data
configInterface.updatePuzzle(newPuzzleData);

// Clean up
configInterface.destroy();
```

### PuzzleManagementInterface

```typescript
import { PuzzleManagementInterface } from './PuzzleManagementInterface.js';

// Create management interface with all features
const managementInterface = new PuzzleManagementInterface(
  container,
  puzzle,
  {
    showConfiguration: true,
    showStatusControls: true,
    showOverview: true,
  },
  (updatedPuzzle) => {
    // Handle puzzle updates
    console.log('Puzzle updated:', updatedPuzzle);
  }
);

// Update puzzle data
managementInterface.updatePuzzle(newPuzzleData);

// Clean up
managementInterface.destroy();
```

### ModeratorAccess Utility

```typescript
import { getModeratorAccess, requireModerator } from '../utils/ModeratorAccess.js';

// Check permissions
const moderatorAccess = getModeratorAccess();
if (moderatorAccess.canConfigurePuzzles()) {
  // Show configuration interface
}

// Use decorators for method protection
class PuzzleManager {
  @requireModerator
  public deletePuzzle(puzzleId: string): void {
    // This method can only be called by moderators
  }
}

// Validate specific actions
const validation = moderatorAccess.validateModeratorAction(
  'canConfigurePuzzles',
  'configure puzzle settings'
);

if (!validation.allowed) {
  console.error(validation.message);
}
```

## Requirements Satisfied

This implementation satisfies the following requirements:

### LogicalTreeVisualization

- **4.2**: Interactive tree component for branching logic paths
- **6.2**: Visual tree structure shows logical progression and relationships between moves

### RealTimeStateManager

- **3.2**: Automatic refresh when moves are accepted through polling mechanism
- **5.2**: Real-time updates for puzzle completion detection
- **6.4**: Notification system for puzzle completion and state changes

### PuzzleConfigurationInterface

- **7.1**: Controls for voting thresholds and timing settings configuration
- **7.2**: Branching permission toggles and management
- **7.4**: Moderator-only access controls with permission validation

### PuzzleManagementInterface

- **7.1**: Integrated voting threshold and timing configuration
- **7.2**: Comprehensive branching permission management
- **7.4**: Complete moderator access control system with role-based permissions

## Technical Details

### LogicalTreeVisualization

- Built with Phaser.js graphics system
- Responsive layout with automatic node positioning
- Efficient rendering for large tree structures
- Touch and mouse interaction support
- Customizable styling and colors

### RealTimeStateManager

- Event-driven architecture with typed event system
- Configurable polling with retry logic and error handling
- Browser notification API integration
- Memory-efficient state comparison and change detection
- Proper resource cleanup and lifecycle management
