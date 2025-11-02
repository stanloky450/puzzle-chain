# Collaborative Logic Puzzle - Integration Guide

This document describes the complete integration of all components in the Collaborative Logic Puzzle system and provides testing instructions.

## System Architecture Overview

The system consists of three main layers:

1. **Client Layer** - Web interface built with Phaser.js and TypeScript
2. **Server Layer** - Express.js API with Redis persistence
3. **Shared Layer** - Common types and utilities

## Component Integration Map

### Server-Side Integration

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Puzzle Engine │────│  Move Validator │────│  State Manager  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 │
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│Solution Detector│────│  Vote Tracker   │────│Challenge Resolver│
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 │
                    ┌─────────────────┐
                    │   Redis Store   │
                    └─────────────────┘
```

### Client-Side Integration

```
┌─────────────────────────────────────────────────────────────┐
│                IntegratedPuzzleInterface                    │
├─────────────────┬─────────────────┬─────────────────────────┤
│ PuzzleVisualization │ LogicalTreeViz │ MoveSubmissionForm    │
├─────────────────┼─────────────────┼─────────────────────────┤
│ VoteTrackingDisplay │ ChallengeResolution │ SolutionDetection │
├─────────────────┼─────────────────┼─────────────────────────┤
│ RealTimeStateManager │ ErrorHandling │ LoadingIndicators     │
└─────────────────┴─────────────────┴─────────────────────────┘
```

## Integration Points

### 1. API Integration

All client components communicate with the server through standardized API endpoints:

- **Puzzle Management**: `/api/puzzle/*`
- **Move Operations**: `/api/move/*`
- **State Management**: `/api/state/*`
- **Solution Detection**: `/api/solution/*`
- **Vote Tracking**: `/api/votes/*`
- **Comment Parsing**: `/api/comments/*`
- **Challenge Resolution**: `/api/challenges/*`

### 2. Real-Time Updates

The `RealTimeStateManager` component provides live updates across all client components:

```typescript
// State updates flow through the system
StateManager → PuzzleVisualization
            → LogicalTreeVisualization
            → MoveSubmissionForm
            → VoteTrackingDisplay
            → SolutionDetection
```

### 3. Event-Driven Communication

Components communicate through a centralized event system:

```typescript
// Example event flow
MoveSubmissionForm.onMoveSubmitted
  → IntegratedPuzzleInterface.handleMoveSubmission
  → API call to /api/move/submit
  → StateManager refresh
  → All components update
```

## Testing the Integration

### 1. Manual Testing with Integration Test Page

Open the integration test page in your browser:

```
http://localhost:3000/integration-test.html
```

This page provides:

- Server health checks
- Complete workflow testing
- Individual component testing
- Error handling verification

### 2. Automated Integration Tests

Run the integration test suite:

```bash
npm run test -- --run src/server/__tests__/integration-workflow.test.ts
```

### 3. Complete Workflow Testing

#### Test Scenario 1: Basic Puzzle Lifecycle

1. **Create Puzzle**

   ```bash
   curl -X POST http://localhost:3000/api/puzzle/create \
     -H "Content-Type: application/json" \
     -d '{
       "seed": {
         "story": "Test puzzle story",
         "constraints": ["Constraint 1", "Constraint 2"],
         "winCondition": "Solve the puzzle"
       },
       "config": {
         "upvoteThreshold": 3,
         "timeWindow": 48,
         "allowBranching": true
       }
     }'
   ```

2. **Submit Move**

   ```bash
   curl -X POST http://localhost:3000/api/move/submit \
     -H "Content-Type: application/json" \
     -d '{
       "puzzleId": "PUZZLE_ID_FROM_STEP_1",
       "claim": "Test claim",
       "reason": "Test reasoning",
       "respondsTo": "root"
     }'
   ```

3. **Check State**

   ```bash
   curl http://localhost:3000/api/state/PUZZLE_ID_FROM_STEP_1
   ```

4. **Validate Solution**
   ```bash
   curl -X POST http://localhost:3000/api/solution/PUZZLE_ID_FROM_STEP_1/validate \
     -H "Content-Type: application/json" \
     -d '{
       "claim": "Solution claim",
       "reason": "Solution reasoning",
       "respondsTo": "root"
     }'
   ```

#### Test Scenario 2: Branching Logic

1. Create puzzle (as above)
2. Submit initial move
3. Submit two competing moves responding to the same parent
4. Verify tree structure shows branching
5. Test branch navigation in UI

#### Test Scenario 3: Challenge Resolution

1. Create puzzle and submit move
2. Submit challenge to the move
3. Verify challenge appears in challenges endpoint
4. Test challenge resolution workflow

### 4. Performance Testing

#### Load Testing

Test with multiple concurrent requests:

```bash
# Create multiple puzzles simultaneously
for i in {1..10}; do
  curl -X POST http://localhost:3000/api/puzzle/create \
    -H "Content-Type: application/json" \
    -d '{"seed":{"story":"Load test '$i'","constraints":["Test"],"winCondition":"Test"},"config":{"upvoteThreshold":3,"timeWindow":48,"allowBranching":true}}' &
done
wait
```

#### Memory Usage Testing

Monitor Redis memory usage during heavy operations:

```bash
# Check Redis memory usage
curl http://localhost:3000/api/metrics?hours=1
```

## Integration Verification Checklist

### Server Integration

- [ ] All API endpoints respond correctly
- [ ] Redis persistence works across all components
- [ ] Error handling propagates properly
- [ ] Vote tracking integrates with move validation
- [ ] Challenge resolution affects puzzle state
- [ ] Solution detection triggers completion workflow

### Client Integration

- [ ] All UI components load without errors
- [ ] Real-time updates work across all components
- [ ] Move submission updates tree visualization
- [ ] Vote changes reflect in displays
- [ ] Challenge submission opens resolution interface
- [ ] Solution detection shows completion workflow
- [ ] Error states display properly
- [ ] Loading states work during API calls

### End-to-End Integration

- [ ] Complete puzzle lifecycle works from creation to solution
- [ ] Branching logic creates and displays alternative paths
- [ ] Vote thresholds properly accept/reject moves
- [ ] Challenge resolution affects move status
- [ ] Solution validation correctly identifies valid solutions
- [ ] Puzzle completion triggers all necessary updates
- [ ] State persistence survives server restarts
- [ ] Multiple users can interact simultaneously

## Common Integration Issues

### 1. CORS Issues

If client can't connect to server:

```typescript
// Add to server configuration
app.use(
  cors({
    origin: ['http://localhost:3000', 'http://localhost:5173'],
    credentials: true,
  })
);
```

### 2. Redis Connection Issues

Check Redis connection:

```bash
curl http://localhost:3000/api/health
```

### 3. Component Loading Issues

Verify all imports are correct:

```typescript
// Check for proper .js extensions in imports
import { Component } from './Component.js';
```

### 4. State Synchronization Issues

If components show different states:

- Check real-time state manager is running
- Verify API endpoints return consistent data
- Check for race conditions in state updates

## Deployment Integration

### Development Environment

```bash
npm run dev
```

This starts:

- Client development server (Vite)
- Server with hot reload
- Devvit playtest environment

### Production Build

```bash
npm run build
npm run deploy
```

### Environment Variables

Required for full integration:

```env
WEBBIT_PORT=3000
REDIS_URL=redis://localhost:6379
NODE_ENV=production
```

## Monitoring Integration

### Health Checks

- `/api/health` - Overall system health
- `/api/metrics` - Performance metrics
- `/api/debug/check-integrity/:puzzleId` - State integrity

### Logging

All components log to console with structured format:

```
[TIMESTAMP] [COMPONENT] [LEVEL] Message
```

### Error Tracking

Errors are captured and reported through:

- Server-side error middleware
- Client-side global error handler
- Component-specific error boundaries

## Next Steps

After verifying integration:

1. **Performance Optimization** (Task 10.2)

   - Implement caching strategies
   - Optimize tree rendering
   - Add Redis query optimization

2. **Production Deployment**

   - Set up monitoring
   - Configure error reporting
   - Implement backup strategies

3. **User Testing**
   - Conduct usability testing
   - Gather performance feedback
   - Iterate on user experience

## Support

For integration issues:

1. Check the integration test page results
2. Review server logs for API errors
3. Verify Redis data integrity
4. Test individual components in isolation
5. Check network connectivity between client and server
