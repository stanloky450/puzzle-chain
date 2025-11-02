# Design Document

## Overview

The Collaborative Logic Puzzle game is a Reddit-native application that transforms traditional logic puzzles into social, community-driven experiences. The system leverages Reddit's existing commenting and voting infrastructure while adding game-specific validation, state management, and progression tracking.

The application consists of a client-side interface for puzzle interaction and visualization, server-side APIs for game logic and validation, and Redis-based persistence for puzzle state and move tracking.

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Reddit Platform"
        Post[Reddit Post]
        Comments[Reddit Comments]
        Votes[Reddit Voting]
    end
    
    subgraph "Devvit App"
        Client[Client Interface]
        Server[Express Server]
        Redis[(Redis Store)]
    end
    
    subgraph "Game Components"
        PuzzleEngine[Puzzle Engine]
        MoveValidator[Move Validator]
        StateManager[State Manager]
        TreeVisualizer[Tree Visualizer]
    end
    
    Post --> Client
    Comments --> Server
    Votes --> Server
    Client <--> Server
    Server <--> Redis
    Server --> PuzzleEngine
    Server --> MoveValidator
    Server --> StateManager
    Client --> TreeVisualizer
```

### Component Interaction Flow

1. **Puzzle Creation**: Moderator creates puzzle seed through client interface
2. **Move Submission**: Players submit moves via structured comment format
3. **Validation**: Server validates move logic and format
4. **Voting Integration**: Reddit's native voting determines move acceptance
5. **State Updates**: Accepted moves update puzzle state in Redis
6. **Visualization**: Client displays current puzzle tree and progress

## Components and Interfaces

### Client Components

#### PuzzleDisplay Component
- **Purpose**: Renders current puzzle state, accepted moves, and logical tree
- **Key Features**:
  - Interactive tree visualization of logical progression
  - Highlighting of current puzzle state and remaining goals
  - Branch visualization for alternative reasoning paths
  - Real-time updates as moves are accepted

#### MoveSubmission Component
- **Purpose**: Provides interface for submitting new logical moves
- **Key Features**:
  - Structured form for move format validation
  - Reference selection for prior moves
  - Real-time logical consistency checking
  - Preview of move before submission

#### PuzzleCreation Component
- **Purpose**: Interface for moderators to create new puzzles
- **Key Features**:
  - Puzzle seed editor with validation
  - Constraint definition tools
  - Win condition specification
  - Configuration of voting thresholds and timing

### Server Components

#### Puzzle Engine (`/src/server/core/puzzle-engine.ts`)
- **Purpose**: Core game logic and puzzle state management
- **Key Methods**:
  - `createPuzzle(seed, constraints, winCondition)`
  - `validateMove(move, currentState)`
  - `checkSolution(move, winCondition)`
  - `updatePuzzleState(acceptedMove)`

#### Move Validator (`/src/server/core/move-validator.ts`)
- **Purpose**: Validates move format and logical consistency
- **Key Methods**:
  - `validateMoveFormat(moveText)`
  - `checkLogicalConsistency(move, priorMoves, constraints)`
  - `detectContradictions(move, acceptedMoves)`

#### State Manager (`/src/server/core/state-manager.ts`)
- **Purpose**: Manages puzzle state persistence and retrieval
- **Key Methods**:
  - `savePuzzleState(puzzleId, state)`
  - `getPuzzleState(puzzleId)`
  - `addAcceptedMove(puzzleId, move)`
  - `getBranchState(puzzleId, branchId)`

### API Endpoints

#### Puzzle Management
- `POST /api/puzzle/create` - Create new puzzle
- `GET /api/puzzle/:id` - Get puzzle state
- `PUT /api/puzzle/:id/config` - Update puzzle configuration

#### Move Operations
- `POST /api/move/submit` - Submit new move
- `GET /api/move/:id/validate` - Validate move logic
- `POST /api/move/:id/challenge` - Challenge existing move
- `GET /api/moves/:puzzleId` - Get all moves for puzzle

#### Game State
- `GET /api/state/:puzzleId` - Get current puzzle state
- `GET /api/tree/:puzzleId` - Get logical tree structure
- `POST /api/solution/:puzzleId/validate` - Validate solution claim

## Data Models

### Puzzle Model
```typescript
interface Puzzle {
  id: string;
  postId: string;
  seed: {
    story: string;
    constraints: string[];
    winCondition: string;
  };
  config: {
    upvoteThreshold: number;
    timeWindow: number; // hours
    allowBranching: boolean;
  };
  status: 'active' | 'solved' | 'abandoned';
  createdAt: Date;
  solvedAt?: Date;
}
```

### Move Model
```typescript
interface Move {
  id: string;
  puzzleId: string;
  moveNumber: number;
  claim: string;
  reason: string;
  respondsTo: string; // 'root' or move ID
  author: string;
  submittedAt: Date;
  status: 'pending' | 'accepted' | 'rejected' | 'challenged';
  votes: {
    upvotes: number;
    downvotes: number;
  };
  branchId?: string;
}
```

### PuzzleState Model
```typescript
interface PuzzleState {
  puzzleId: string;
  acceptedMoves: Move[];
  branches: Branch[];
  currentLogicalState: string[];
  remainingGoals: string[];
  isSolved: boolean;
  solutionPath?: string[];
}
```

### Branch Model
```typescript
interface Branch {
  id: string;
  puzzleId: string;
  parentMoveId: string;
  moves: Move[];
  isActive: boolean;
  mergedWith?: string; // branch ID if merged
}
```

## Error Handling

### Client-Side Error Handling
- **Network Failures**: Retry logic with exponential backoff
- **Validation Errors**: Real-time feedback with specific error messages
- **State Conflicts**: Automatic refresh and conflict resolution prompts

### Server-Side Error Handling
- **Invalid Moves**: Detailed validation error responses
- **Logic Contradictions**: Structured contradiction detection and reporting
- **State Corruption**: Automatic state recovery from Redis backups
- **Rate Limiting**: Move submission throttling per user

### Error Response Format
```typescript
interface ErrorResponse {
  status: 'error';
  code: string;
  message: string;
  details?: {
    field?: string;
    expected?: string;
    received?: string;
    suggestions?: string[];
  };
}
```

## Testing Strategy

### Unit Testing
- **Puzzle Engine**: Test logical validation algorithms
- **Move Validator**: Test format parsing and consistency checking
- **State Manager**: Test Redis operations and state transitions

### Integration Testing
- **API Endpoints**: Test complete request/response cycles
- **Reddit Integration**: Test comment parsing and vote tracking
- **State Persistence**: Test Redis data integrity

### End-to-End Testing
- **Puzzle Lifecycle**: Test complete puzzle creation to solution flow
- **Branching Logic**: Test alternative reasoning path handling
- **Vote Integration**: Test move acceptance based on Reddit votes

### Performance Testing
- **Tree Visualization**: Test rendering performance with large logical trees
- **State Queries**: Test Redis query performance with complex puzzle states
- **Concurrent Users**: Test system behavior with multiple simultaneous players

## Security Considerations

### Input Validation
- **Move Content**: Sanitize all user-submitted move text
- **Puzzle Seeds**: Validate puzzle creation inputs
- **SQL Injection**: Use parameterized Redis queries

### Authentication
- **Reddit Integration**: Leverage Devvit's built-in Reddit authentication
- **Moderator Actions**: Verify moderator permissions for puzzle management
- **Rate Limiting**: Prevent spam and abuse through move submission limits

### Data Privacy
- **User Data**: Store minimal user information, rely on Reddit context
- **Puzzle Content**: Ensure puzzle content complies with Reddit policies
- **Vote Privacy**: Respect Reddit's vote privacy mechanisms