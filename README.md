# Collaborative Logic Puzzle Chain

A revolutionary social puzzle game that transforms Reddit into a collaborative problem-solving platform. Community members work together to solve complex logic puzzles through structured chains of reasoning, visualized as interactive tree structures. Built with Phaser.js and running natively on Reddit through the Devvit platform, this game combines the power of collective intelligence with engaging visual gameplay.

## What This Game Is

**Collaborative Logic Puzzle Chain** is a unique Reddit-native game where players collectively solve complex logic puzzles by submitting structured logical moves that build upon each other. Each puzzle presents a mystery or problem with specific constraints, and the community works together to reach the solution through a chain of logical reasoning.

The game features a sophisticated dual-interface system that provides both immersive visual gameplay and comprehensive puzzle management:

### 🎮 **Phaser.js Game Interface** (Primary Experience)

The main game experience is built with Phaser.js and provides an immersive, interactive puzzle-solving environment:

- **Interactive Counter Demo**: A fully functional server communication test with real-time increment/decrement functionality that demonstrates the robust client-server architecture
- **Immersive Logic Puzzle Scene**: The centerpiece of the game - a beautifully rendered Phaser.js scene featuring:
  - **Three-Panel Layout**: Left panel shows puzzle details and current state, center panel displays the interactive logic tree, right panel shows selected move information
  - **Interactive Tree Visualization**: Click and drag to navigate through logical reasoning chains, with color-coded status indicators (green for accepted, yellow for pending, red for rejected, orange for challenged)
  - **Branch Navigation**: Explore alternative reasoning paths with intuitive branch selection buttons at the bottom of the screen
  - **Real-time Status Updates**: Live connection indicators with automatic polling and manual refresh capabilities
  - **Solution Detection**: Built-in interface for submitting and validating complete puzzle solutions
  - **Puzzle Completion Workflow**: Celebration screens with statistics, solution path highlighting, and archival features
- **Multi-Scene Architecture**: Seamless navigation flow: Boot → Preloader → MainMenu → Game → PuzzleGame → GameOver
- **Responsive Design**: Automatic scaling and layout adjustment for different screen sizes and orientations
- **Pan and Zoom Controls**: Navigate large logic trees with mouse/touch dragging and scroll wheel zooming

### 🧩 **Integrated Web Interface** (Advanced Management)

A comprehensive web-based interface accessible via URL parameters (`?mode=integrated` or `?mode=puzzle`):

- **Tabbed Organization**: Six distinct sections for different aspects of puzzle management (Puzzle, Moves, Logic Tree, Votes, Challenges, Admin)
- **Real-time Collaboration**: Live updates as the community votes on moves and builds solutions together
- **Advanced Configuration**: Moderator tools for fine-tuning puzzle parameters and managing game state
- **Performance Monitoring**: Built-in performance optimization and monitoring capabilities
- **Move Submission Forms**: Structured interfaces for submitting logical moves with real-time validation
- **Vote Tracking**: Visual displays of community voting patterns and move acceptance status
- **Challenge Resolution**: Tools for disputing and resolving contradictory moves

## What Makes This Game Innovative

**🌳 Interactive Visual Logic Trees**: Unlike traditional text-based puzzle games, this features a sophisticated Phaser.js-powered tree visualization where each logical step is represented as a connected, interactive node. Players can click, drag, zoom, and pan through complex reasoning chains, making even the most intricate logical progressions easy to follow and understand. The tree visualization includes:

- Animated highlighting and pulsing effects for move status changes
- Solution path tracing with gold coloring and checkmarks
- Real-time status updates with color-coded indicators (green/yellow/red/orange)
- Smooth pan and zoom controls with mouse/touch support
- Branch transparency effects for exploring alternative reasoning paths
- Interactive node selection with detailed information panels in the right sidebar

**🤝 Democratic Problem Solving**: Leverages Reddit's social dynamics to create collaborative reasoning where the collective intelligence of the community drives puzzle solutions. The system features:

- Community upvote requirements for move acceptance
- Configurable voting thresholds (1-100 upvotes) based on community size
- Time window enforcement (1-168 hours) to prevent rushed decisions
- Democratic validation system ensuring logical soundness
- Challenge and dispute resolution mechanisms for contradictory moves
- Moderator oversight with comprehensive admin tools

**🔀 Multi-Path Exploration**: Players can explore alternative reasoning paths through an intuitive branching system:

- Different branches represent competing theories and approaches
- Multiple solution strategies can be pursued simultaneously
- Branch merging capabilities for convergent reasoning paths
- Visual branch selector interface at the bottom of the screen
- Support for complex logical structures with multiple concurrent paths
- Branch highlighting and transparency effects for easy navigation

**⚡ Real-time Collaborative Interface**: Features sophisticated live state management with:

- Automatic polling every 5 seconds with configurable intervals
- Manual refresh options with visual feedback via refresh button
- Connection status indicators with retry logic for network issues
- Animated notifications for move acceptance, rejection, and puzzle completion
- Live state synchronization across all users
- Performance monitoring and automatic optimization for large puzzles
- Network resilience with exponential backoff and retry strategies

**📱 Reddit-Native Experience**: Built specifically for Reddit's ecosystem using Devvit:

- Runs directly within Reddit posts as a native app
- Combines Reddit's social features with rich interactive gameplay
- Full-screen game interface that feels natural to Reddit users
- Supports both desktop and mobile Reddit experiences
- Automatic responsive design for different screen sizes and orientations
- Touch and mouse input support for cross-platform compatibility

**🎮 Dual-Interface Architecture**: Offers both immersive and comprehensive experiences:

- **Phaser.js Game Mode**: Visual, interactive puzzle-solving with animated tree navigation and three-panel layout
- **Integrated Web Interface**: Comprehensive management system with six-tab organization (Puzzle, Moves, Logic Tree, Votes, Challenges, Admin)
- Seamless switching between modes via URL parameters (`?mode=integrated`)
- Each interface optimized for different user types and preferences
- Shared real-time state management across both interfaces

**🧩 Structured Move Format**: Implements a unique move submission system:

- Specific format: "Move # — [Claim] — Reason: [justification] — Responds to: [prior move]"
- Real-time format validation with immediate feedback
- Logic validation to prevent contradictions
- Constraint checking against puzzle rules
- Reference validation ensuring proper move chains
- Character count feedback and progress indicators

**🎯 Rich Mystery Integration**: Features a compelling locked-room murder mystery as sample content:

- **Story**: Wealthy businessman found dead in locked study
- **Suspects**: Butler, business partner, estranged son with distinct motives
- **Constraints**: Locked room, timeline evidence, access restrictions, weapon limitations
- **Sample Content**: 5 interconnected moves demonstrating branching logic and challenge resolution
- **Interactive Elements**: Clickable investigation points, evidence tracking, real-time status updates

**🏆 Comprehensive Completion System**: Full celebration workflow when puzzles are solved:

- Detailed completion statistics (total moves, solution path length, time to solution)
- Participant count and engagement metrics
- Branches explored and alternative paths considered
- Solution path highlighting with animated gold effects and checkmarks
- Sharing capabilities and data export functionality
- Achievement tracking and community recognition
- Celebration screens with confetti animations and success messages

**🔧 Advanced Moderation Tools**: Sophisticated puzzle management capabilities:

- Real-time puzzle configuration interface with role-based access
- Voting threshold management with community size recommendations
- Time window controls with activity-based presets
- Branching permissions toggle with impact visualization
- State integrity checking with automatic corruption detection
- Performance monitoring with real-time metrics and optimization
- Error recovery systems with automatic state restoration
- Comprehensive admin controls accessible through integrated interface mode

**🚀 Technical Innovation**: Built with cutting-edge web technologies:

- **Phaser.js 3.88.2**: Advanced 2D graphics engine for smooth animations and interactions
- **TypeScript**: Full type safety across client and server with strict validation
- **Express.js + Redis**: Robust backend with persistent state management
- **Vite Build System**: Fast development and optimized production builds
- **Responsive Design**: Automatic scaling and layout adjustment for all screen sizes
- **Real-time Architecture**: Live state synchronization with automatic polling and manual refresh
- **Error Handling**: Comprehensive error recovery with user-friendly messaging

## Technology Stack

- **[Devvit](https://developers.reddit.com/)**: Reddit's developer platform for building native Reddit apps
- **[Phaser.js](https://phaser.io/)**: 2D graphics engine for interactive game scenes and UI components
- **[Express](https://expressjs.com/)**: Server-side API for game logic and validation
- **[Redis](https://redis.io/)**: Data persistence for puzzle states and move tracking
- **[TypeScript](https://www.typescriptlang.org/)**: Type-safe development across client and server
- **[Vite](https://vite.dev/)**: Build tool for optimized client and server bundles

### Game Architecture

- **Multi-Scene Structure**: Boot → Preloader → MainMenu → Game/PuzzleGame → GameOver
- **Responsive Design**: Automatic scaling and layout adjustment for different screen sizes
- **API Integration**: RESTful endpoints for counter operations and puzzle management
- **Component-Based**: Modular game components for puzzle visualization and interaction

## Current Implementation Status

### ✅ **Fully Implemented**

**Core Game Engine**:

- Phaser.js-powered interactive interface with smooth animations and responsive design
- Multi-scene architecture (Boot, Preloader, MainMenu, Game, PuzzleGame, GameOver)
- Automatic scaling and layout adjustment for different screen sizes and orientations
- Touch and mouse input support for cross-platform compatibility

**Interactive Counter System**:

- Complete server integration with Express.js API endpoints (`/api/increment`, `/api/decrement`, `/api/init`)
- Redis-based state persistence and data synchronization
- Real-time counter updates with increment/decrement functionality
- Demonstrates full client-server communication flow with error handling

**Logic Puzzle Framework**:

- Complete puzzle visualization with interactive tree structures using LogicalTreeVisualization component
- Node-based move representation with color-coded status indicators (green/yellow/red/orange)
- Detailed move information panels with claims, reasoning, votes, and metadata
- Branch selection and highlighting system for exploring alternative reasoning paths
- Real-time state management with automatic polling (5-second intervals) and manual refresh options
- Visual notification system with animated alerts for move acceptance and puzzle completion

**Three-Panel Interface Layout**:

- **Left Panel**: PuzzleVisualization component showing story, constraints, win condition, and current state
- **Center Panel**: LogicalTreeVisualization with interactive tree navigation, pan/zoom controls
- **Right Panel**: Selected move information display with detailed move metadata
- **Bottom Panel**: Branch selector with interactive buttons for exploring alternative reasoning paths

**Sample Content Integration**:

- Pre-loaded detective mystery with locked-room murder scenario
- 5 interconnected sample moves demonstrating branching logic and challenge resolution
- Complete constraint system with timeline evidence and access restrictions
- Interactive elements with clickable nodes and real-time status updates

**Backend Systems**:

- Express.js API with comprehensive endpoint coverage for all game operations
- Redis-based state management and data persistence
- Complete puzzle creation and validation engine with logical consistency checking
- Move format parsing and validation with constraint checking and contradiction detection
- Voting threshold and time window enforcement for democratic move acceptance
- Full test coverage with unit tests for core logic and integration tests for API endpoints

**Dual-Interface Architecture**:

- **Phaser.js Game Mode**: Primary visual experience with animated tree navigation
- **Integrated Web Interface**: Comprehensive management system with six-tab organization
- URL parameter switching (`?mode=integrated`) for seamless mode transitions
- Shared state management across both interfaces

### 🚧 **In Development**

**Enhanced User Interface Components**:

- Move submission forms with real-time validation and format checking
- Puzzle creation interface for moderators with constraint and win condition editors
- Advanced filtering and search capabilities within large logic trees
- Enhanced mobile optimization and gesture controls

**Live Reddit Integration**:

- Real-time synchronization with Reddit comments and voting systems
- Challenge submission and resolution workflows with community moderation
- Automatic puzzle posting and community engagement features
- Integration with Reddit's native notification and messaging systems

**Performance Optimization**:

- Tree rendering optimization for large puzzles with hundreds of moves
- Memory management and object pooling for smooth animations
- Network request optimization with connection pooling and retry logic
- Automatic performance monitoring and optimization suggestions

### 🎯 **Ready for Testing**

The game is currently in a fully playable state with:

- Complete Phaser.js game interface with all core features
- Working server communication and state persistence
- Interactive tree visualization with sample mystery content
- Real-time collaboration features and notification system
- Responsive design for desktop and mobile devices
- Comprehensive error handling and recovery systems

## Getting Started

> Make sure you have Node 22+ downloaded on your machine before running!

1. Clone this repository or run `npm create devvit@latest --template=phaser`
2. Install dependencies: `npm install`
3. Set up your Reddit developer account and connect it to the Devvit CLI
4. Run the development server: `npm run dev`
5. Open the provided playtest URL to access the game on Reddit

## How to Play

The game offers two distinct ways to play, each providing a unique collaborative puzzle-solving experience:

### 🎮 **Phaser.js Game Mode** (Primary Experience)

#### 1. **Launch the Game**

- Click the "Play" button on the Reddit post to open the full-screen game interface
- The game loads with automatic responsive design that works on both desktop and mobile
- You'll see the main menu with the game logo and "Main Menu" title

#### 2. **Navigate the Game Scenes**

The game follows a multi-scene architecture with smooth transitions:

- **Boot Scene**: Initial loading and asset preparation
- **Preloader**: Asset loading with progress bar
- **Main Menu**: Click anywhere on the screen to enter the main game hub
- **Game Hub**: The central area with multiple interactive options including:
  - **Interactive Counter Demo**: Test real-time server communication with shared increment/decrement buttons
  - **Logic Puzzle Button**: Access the main collaborative puzzle-solving interface
  - **Game Over Button**: Navigate to end scene for testing
- **Puzzle Game**: The main collaborative puzzle-solving experience
- **Game Over**: End scene with return to main menu option

#### 3. **Interactive Counter Demo**

- **Purpose**: Demonstrates real-time server communication and collaborative foundation
- **Controls**:
  - Click the green "Increment" button to increase the shared counter
  - Click the red "Decrement" button to decrease the shared counter
  - The counter value persists across sessions and is shared between all users
  - Watch the count update in real-time as other players interact with it
- **Technical Features**:
  - Full API integration with `/api/increment` and `/api/decrement` endpoints
  - Redis-based state persistence
  - Error handling for network issues
  - Responsive button design with hover effects

#### 4. **Main Logic Puzzle Experience**

- **Access**: Click the purple "Logic Puzzle" button from the game hub
- **Interface Layout**: Sophisticated three-panel design optimized for puzzle solving:

  **Left Panel (Puzzle Details)**:

  - Story background and mystery setup (e.g., locked-room murder mystery)
  - Complete constraint list that governs valid moves
  - Win condition clearly stated
  - Current logical state showing established facts
  - Remaining goals to be solved
  - Real-time state updates

  **Center Panel (Interactive Tree Visualization)**:

  - Visual representation of all logical moves as connected nodes
  - Pan by dragging, zoom with mouse wheel or pinch gestures
  - Color-coded status indicators:
    - **Green nodes**: Accepted moves forming the logical foundation
    - **Yellow nodes**: Pending moves awaiting community votes
    - **Red nodes**: Rejected moves that didn't meet criteria
    - **Orange nodes**: Challenged moves under dispute
  - Animated connections showing logical flow between moves
  - Solution path highlighting with gold coloring and checkmarks
  - Branch exploration with visual transparency effects

  **Right Panel (Move Information)**:

  - Detailed information about selected moves
  - Author, submission time, and voting status
  - Full claim and reasoning text
  - Response chain context showing logical progression
  - Move validation status and community feedback

#### 5. **Advanced Interactive Features**

- **Node Selection**: Click any move node to view detailed information in the right panel
- **Tree Navigation**:
  - Drag to pan around large trees
  - Mouse wheel or pinch to zoom in/out
  - "Reset View" button to center and scale the tree optimally
- **Branch Management**:
  - Branch selector buttons at the bottom for exploring alternative reasoning paths
  - Visual highlighting of selected branches
  - Support for multiple concurrent reasoning approaches
- **Real-Time Collaboration**:
  - Automatic polling every 5 seconds with configurable intervals
  - Visual connection status indicators with retry logic
  - Manual refresh capability for immediate updates
  - Animated notifications for move acceptance, rejection, and puzzle completion
  - Live state synchronization across all users

#### 6. **Solution Detection and Completion**

- **Solution Interface**: Dedicated solution submission and validation system accessible via "Solutions" button
- **Automated Detection**: System recognizes when valid solutions are submitted
- **Celebration Workflow**: Full-screen celebration experience featuring:
  - Comprehensive puzzle completion statistics
  - Solution path highlighting with animated effects
  - Sharing and export capabilities
  - Achievement tracking and participant recognition
  - Option to start new puzzles or return to tree view
- **Solution Path Visualization**: Winning logical chain highlighted in gold with checkmarks

#### 7. **Sample Mystery Content**

The game includes a pre-loaded detective mystery demonstrating all features:

- **Story**: Wealthy businessman found dead in locked study
- **Suspects**: Butler, business partner, estranged son
- **Constraints**: Locked room, timeline evidence, access restrictions
- **Sample Moves**: 5 interconnected moves showing branching logic and challenge resolution
- **Interactive Elements**: Clickable nodes, vote tracking, status updates

### 🧩 **Integrated Web Interface Mode** (Advanced Management)

#### 1. **Access the Advanced Interface**

- Add `?mode=integrated` or `?mode=puzzle` to the game URL
- Opens a comprehensive web-based puzzle management system
- Designed for power users, moderators, and detailed puzzle analysis
- Features tabbed organization with six distinct sections

#### 2. **Comprehensive Interface Sections**

**Puzzle Tab**:

- Complete puzzle visualization with story, constraints, and win conditions
- Solution detection and validation tools
- Puzzle health monitoring and progress tracking
- State integrity checking and validation

**Moves Tab**:

- Enhanced move submission forms with real-time validation
- Chronological list of all community moves
- Move status tracking and voting information
- Format checking and logic validation feedback

**Logic Tree Tab**:

- Alternative tree visualization with advanced controls
- Branch management and merging capabilities
- Tree structure export and import functionality
- Advanced filtering and search within large trees

**Votes Tab**:

- Community voting pattern analysis
- Move acceptance rate monitoring
- Participation statistics and engagement metrics
- Vote threshold management and configuration

**Challenges Tab**:

- Challenge submission interface for disputing moves
- Contradiction resolution workflows
- Community moderation tools
- Dispute tracking and resolution history

**Admin Tab** (Moderator Access):

- Comprehensive puzzle configuration interface
- Voting threshold management (1-100 upvotes)
- Time window controls (1-168 hours)
- Branching permissions and impact visualization
- State validation and integrity checking
- Performance monitoring and optimization tools
- Puzzle export/import and archival features

#### 3. **Advanced Collaboration Features**

- **Real-Time State Management**: Live updates across all interface components
- **Performance Monitoring**: Built-in optimization for large puzzles
- **Error Recovery**: Comprehensive error handling with automatic state restoration
- **Network Resilience**: Retry logic and connection pooling for reliability
- **Mobile Optimization**: Responsive design for desktop and mobile moderators

### 🎯 **Step-by-Step Gameplay Instructions**

#### **Getting Started (First-Time Players)**:

1. **Launch the Game**: Click "Play" on the Reddit post to open the full-screen interface
2. **Navigate the Main Menu**: Click anywhere on the main menu screen to enter the game hub
3. **Try the Counter Demo**: Click "Increment" and "Decrement" buttons to understand real-time collaboration
4. **Enter the Puzzle Game**: Click the purple "Logic Puzzle" button to access the main experience
5. **Explore the Sample Mystery**: Examine the pre-loaded detective puzzle to understand the format

#### **Understanding the Puzzle Interface**:

1. **Read the Left Panel**: Study the story, constraints, and win condition carefully
2. **Examine the Tree**: Click on nodes in the center panel to see move details in the right panel
3. **Navigate the Tree**: Use mouse drag to pan, scroll wheel to zoom, explore different reasoning paths
4. **Check Status Indicators**: Green = accepted, Yellow = pending, Red = rejected, Orange = challenged
5. **Use Branch Selector**: Click branch buttons at the bottom to explore alternative reasoning paths

#### **Participating in Collaborative Solving**:

1. **Study Existing Moves**: Click on nodes to understand the current logical progression
2. **Identify Gaps**: Look for missing logical steps or unexplored reasoning paths
3. **Submit New Moves**: Use the structured format: "Move # — [Claim] — Reason: [justification] — Responds to: [prior move]"
4. **Vote on Moves**: Participate in community validation by voting on pending moves
5. **Challenge Invalid Moves**: Use the challenge system to dispute contradictory or flawed reasoning

#### **Advanced Features**:

1. **Solution Detection**: Click the "Solutions" button when you believe the puzzle is solved
2. **Real-Time Updates**: Watch for notifications about move acceptance, rejection, and puzzle completion
3. **Branch Exploration**: Use the branch selector to explore alternative reasoning approaches
4. **Performance Monitoring**: The system automatically optimizes for large puzzles
5. **Export and Share**: Use admin tools to export completed puzzles for reference

#### **For Moderators and Advanced Users**:

1. **Access Integrated Mode**: Add `?mode=integrated` to the URL for comprehensive management
2. **Configure Puzzles**: Use the Admin tab to set voting thresholds and time windows
3. **Monitor Progress**: Track community engagement and puzzle health metrics
4. **Resolve Disputes**: Use challenge resolution tools to maintain logical integrity
5. **Archive Completed Puzzles**: Export and preserve successful collaborative solutions

### Current Game Features

#### 🎮 **Phaser.js Game Scenes**

**🏠 Main Menu Scene**:

- Responsive logo and title display with automatic scaling
- Click-to-continue navigation to the main game hub
- Smooth background and visual effects
- Automatic layout adjustment for different screen sizes and orientations

**🎯 Interactive Counter Demo**:

- Test server communication and data persistence with Redis backend
- Real-time increment/decrement functionality with visual feedback
- Demonstrates the foundation for collaborative features
- Counter value persists across sessions and is shared between users
- Hover effects and responsive button design
- Direct API integration with `/api/increment` and `/api/decrement` endpoints
- Error handling for network issues

**🧩 Logic Puzzle Scene** (Main Game Experience):

- **Immersive Interface**: Full Phaser.js-powered puzzle interface with three-panel layout
- **Interactive Tree Visualization**:
  - Click and drag navigation with pan/zoom controls
  - Color-coded move status indicators (green/yellow/red/orange)
  - Animated node highlighting and selection feedback
  - Solution path highlighting with gold coloring and checkmarks
  - Branch exploration with visual transparency effects
- **Real-Time Collaboration**:
  - Automatic polling every 5 seconds with retry logic
  - Visual connection status indicators
  - Manual refresh capability
  - Animated notifications for move acceptance/rejection
  - Live state synchronization across users
- **Sample Detective Mystery**:
  - Pre-loaded locked-room murder mystery with 5 interconnected moves
  - Demonstrates branching logic and challenge resolution
  - Interactive exploration of logical reasoning chains
- **Solution Detection Interface**:
  - Dedicated solution submission and validation system
  - Automated solution candidate identification
  - Moderator confirmation workflow
- **Puzzle Completion Workflow**:
  - Full celebration screen with statistics and achievements
  - Solution path highlighting and animation
  - Sharing and export capabilities
  - Archive functionality for completed puzzles

**🏁 Game Over Scene**:

- Celebration screen for completed puzzles
- Return to main menu functionality
- Clean scene transitions with responsive design

#### 🌐 **Integrated Web Interface**

**📋 Comprehensive Puzzle Management**:

- Full-featured web interface accessible via URL parameters (`?mode=integrated` or `?mode=puzzle`)
- Six-tab organization: Puzzle, Moves, Logic Tree, Votes, Challenges, Admin
- Real-time component updates and state synchronization
- Responsive design optimized for both desktop and mobile browsers

**✍️ Move Submission System**:

- Structured move format with real-time validation: "Move # — [Claim] — Reason: [justification] — Responds to: [prior move]"
- Format checking, logic validation, and constraint verification
- Community voting integration with configurable thresholds
- Move status tracking with visual feedback and notifications

**🌳 Advanced Tree Visualization**:

- Alternative tree visualization with advanced controls
- Interactive node selection and detailed move information
- Branch exploration and highlighting capabilities
- Solution path visualization with animated highlighting
- Export functionality for tree structures

**⚙️ Moderator Tools**:

- Comprehensive puzzle configuration interface with role-based access
- Voting threshold management (1-100 upvotes) with community size recommendations
- Timing controls (1-168 hours) with activity-based presets
- Branching permissions toggle with impact visualization
- State validation and integrity checking
- Performance monitoring and optimization tools
- Puzzle export and import capabilities

**🔄 Real-time Collaboration**:

- Live state updates across all interface components
- Automatic refresh with manual override options
- Notification system for move acceptance, rejection, and puzzle completion
- Connection status monitoring with retry logic for network resilience
- Performance monitoring with automatic optimization for large puzzles

#### 🛠️ **Technical Features**

**📱 Responsive Design**:

- Automatic scaling for different screen sizes and orientations
- Mobile-optimized interface elements with touch gesture support
- Cross-platform compatibility (desktop, tablet, mobile)
- Dynamic layout adjustment based on viewport changes

**⚡ Performance Optimization**:

- Built-in performance monitoring with real-time metrics
- Automatic optimization for large puzzles (tree rendering, state management)
- Efficient Phaser.js rendering with object pooling and memory management
- Redis-based caching and state persistence
- Network request optimization with retry logic and connection pooling

**🔒 Error Handling and Recovery**:

- Comprehensive error recovery system with automatic state restoration
- Global error handling with user-friendly error messages and notifications
- Graceful degradation for network issues with offline capability indicators
- State integrity checking with automatic corruption detection and recovery
- Operation monitoring with detailed logging and failure analysis
- Network resilience with exponential backoff and retry strategies

## Development Commands

- `npm run dev`: Starts development server with live Reddit integration
- `npm run build`: Builds client and server for production
- `npm run test`: Runs the comprehensive test suite
- `npm run deploy`: Uploads new version to Reddit
- `npm run launch`: Publishes app for Reddit review
- `npm run login`: Authenticates with Reddit developers
- `npm run check`: Runs type checking, linting, and formatting

## Testing the Game

1. Run `npm run dev` in your terminal
2. Open the provided playtest URL (e.g., `https://www.reddit.com/r/my-app_dev?playtest=my-app`)
3. Click the "Launch App" button in the Reddit post
4. The game will open in full-screen mode within Reddit's interface

### What You Can Test

- **Counter System**: Increment/decrement buttons with server persistence
- **Logic Puzzle Interface**: Interactive tree visualization with sample detective mystery
- **Responsive Design**: Test on different screen sizes and orientations
- **Scene Navigation**: Flow between MainMenu → Game → PuzzleGame → GameOver
- **Real-time Updates**: Automatic polling and manual refresh functionality
- **Visual Feedback**: Status indicators, notifications, and hover effects

## Game Features

### ✅ **Fully Implemented**

**Core Game Engine**:

- Phaser.js-powered interactive interface with smooth animations and responsive design
- Multi-scene architecture (Boot, Preloader, MainMenu, Game, PuzzleGame, GameOver)
- Automatic scaling and layout adjustment for different screen sizes and orientations
- Touch and mouse input support for cross-platform compatibility

**Interactive Visual Interface**:

- Complete logical tree visualization with zoom, pan, and node selection
- Node-based move representation with color-coded status indicators
- Detailed move information panel showing claims, reasoning, votes, and metadata
- Branch selection and highlighting system for exploring alternative reasoning paths
- Real-time state management with automatic polling and manual refresh options
- Visual notification system with animated alerts for move acceptance, rejection, and puzzle completion

**Moderator Configuration System**:

- Comprehensive puzzle configuration interface with role-based access control
- **Voting Threshold Management**: Configurable upvote requirements (1-100) with community size recommendations
- **Timing Controls**: Flexible time window settings (1-168 hours) with activity-based presets
- **Branching Permissions**: Toggle system for alternative reasoning paths with impact visualization
- **Real-time Validation**: Immediate input validation with clear error messaging
- **Configuration Persistence**: Save, reset, and preview functionality with server synchronization
- **Mobile-Responsive Design**: Optimized interface for desktop and mobile moderators
- **Access Security**: Strict moderator-only access with user-friendly permission messaging

**Server Integration**:

- Express.js API with comprehensive endpoint coverage for all game operations
- Redis-based state management and data persistence
- Real-time counter system demonstrating server communication and state synchronization
- Complete puzzle creation and validation engine with logical consistency checking
- Move format parsing and validation with constraint checking and contradiction detection
- Voting threshold and time window enforcement for democratic move acceptance

**Backend Systems**:

- Comprehensive API endpoints for puzzle management, move operations, and game state
- Full test coverage with unit tests for core logic and integration tests for API endpoints
- Branching logic for alternative reasoning paths and branch merging capabilities
- Solution validation system with win condition checking and path reconstruction

### 🚧 **In Development**

**Enhanced User Interface**:

- Move submission forms with real-time validation and format checking
- Puzzle creation interface for moderators with constraint and win condition editors
- Advanced filtering and search capabilities within large logic trees
- Enhanced mobile optimization and gesture controls

**Live Reddit Integration**:

- Real-time synchronization with Reddit comments and voting systems
- Challenge submission and resolution workflows with community moderation
- Automatic puzzle posting and community engagement features
- Integration with Reddit's native notification and messaging systems

**Advanced Features**:

- Animated move acceptance with smooth tree updates and visual effects
- Solution path highlighting with celebration animations
- Performance optimizations for handling complex puzzles with hundreds of moves
- Advanced analytics and statistics tracking for puzzle completion and community engagement

## Architecture

The game uses a **hybrid client-server architecture** optimized for Reddit's platform:

- **Client** (`src/client/`): Phaser.js interactive game interface with tree visualization
- **Server** (`src/server/`): Express.js API with game logic and Reddit integration
- **Shared** (`src/shared/`): Common types and validation schemas
- **Redis**: Persistent storage for puzzle states and move data

## Contributing

This project follows Reddit's Devvit development standards. See the specification documents in `.kiro/specs/` for detailed requirements and implementation guidelines.
