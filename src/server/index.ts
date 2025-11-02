import express from 'express';
// Legacy API response types for compatibility
interface InitResponse {
  type: 'init';
  postId: string;
  count: number;
}

interface IncrementResponse {
  type: 'increment';
  postId: string;
  count: number;
}

interface DecrementResponse {
  type: 'decrement';
  postId: string;
  count: number;
}
import { redis, createServer, context } from '@devvit/web/server';
import { createPost } from './core/post';
import puzzleRouter from './routes/puzzle.js';
import moveRouter from './routes/move.js';
import stateRouter from './routes/state.js';
import votesRouter from './routes/votes.js';
import commentsRouter from './routes/comments.js';
import challengesRouter from './routes/challenges.js';
import solutionRouter from './routes/solution.js';
import performanceRouter from './routes/performance.js';
import { errorHandler, ErrorLogger, asyncHandler, ApiError } from './middleware/errorHandler.js';
import { OperationMonitor } from './core/operation-monitor.js';
import { ErrorRecoveryManager } from './core/error-recovery.js';

const app = express();

// Middleware for JSON body parsing
app.use(express.json());
// Middleware for URL-encoded body parsing
app.use(express.urlencoded({ extended: true }));
// Middleware for plain text body parsing
app.use(express.text());

// Request logging middleware
app.use((req, res, next) => {
  const operationId = OperationMonitor.startOperation('http_request', {
    method: req.method,
    url: req.url,
    userAgent: req.get('User-Agent'),
  });

  // Store operation ID for completion tracking
  (req as any).operationId = operationId;

  // Track response completion
  res.on('finish', () => {
    OperationMonitor.completeOperation(
      operationId,
      'http_request',
      res.statusCode < 400,
      redis,
      res.statusCode >= 400 ? `HTTP_${res.statusCode}` : undefined,
      res.statusCode >= 400 ? `HTTP ${res.statusCode} response` : undefined,
      {
        statusCode: res.statusCode,
        responseTime: Date.now() - parseInt(operationId.split('_')[1] || '0'),
      }
    ).catch((err) => ErrorLogger.error('Failed to complete request monitoring', err));
  });

  next();
});

const router = express.Router();

router.get<{ postId: string }, InitResponse | { status: string; message: string }>(
  '/api/init',
  async (_req, res): Promise<void> => {
    const { postId } = context;

    if (!postId) {
      console.error('API Init Error: postId not found in devvit context');
      res.status(400).json({
        status: 'error',
        message: 'postId is required but missing from context',
      });
      return;
    }

    try {
      const count = await redis.get('count');
      res.json({
        type: 'init',
        postId: postId,
        count: count ? parseInt(count) : 0,
      });
    } catch (error) {
      console.error(`API Init Error for post ${postId}:`, error);
      let errorMessage = 'Unknown error during initialization';
      if (error instanceof Error) {
        errorMessage = `Initialization failed: ${error.message}`;
      }
      res.status(400).json({ status: 'error', message: errorMessage });
    }
  }
);

router.post<{ postId: string }, IncrementResponse | { status: string; message: string }, unknown>(
  '/api/increment',
  async (_req, res): Promise<void> => {
    const { postId } = context;
    if (!postId) {
      res.status(400).json({
        status: 'error',
        message: 'postId is required',
      });
      return;
    }

    res.json({
      count: await redis.incrBy('count', 1),
      postId,
      type: 'increment',
    });
  }
);

router.post<{ postId: string }, DecrementResponse | { status: string; message: string }, unknown>(
  '/api/decrement',
  async (_req, res): Promise<void> => {
    const { postId } = context;
    if (!postId) {
      res.status(400).json({
        status: 'error',
        message: 'postId is required',
      });
      return;
    }

    res.json({
      count: await redis.incrBy('count', -1),
      postId,
      type: 'decrement',
    });
  }
);

router.post('/internal/on-app-install', async (_req, res): Promise<void> => {
  try {
    const post = await createPost();

    res.json({
      status: 'success',
      message: `Post created in subreddit ${context.subredditName} with id ${post.id}`,
    });
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    res.status(400).json({
      status: 'error',
      message: 'Failed to create post',
    });
  }
});

router.post('/internal/menu/post-create', async (_req, res): Promise<void> => {
  try {
    const post = await createPost();

    res.json({
      navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
    });
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    res.status(400).json({
      status: 'error',
      message: 'Failed to create post',
    });
  }
});

// Use router middleware
app.use(router);

// Use API route modules
app.use('/api/puzzle', puzzleRouter);
app.use('/api/move', moveRouter);
app.use('/api/state', stateRouter);
app.use('/api/solution', solutionRouter);
app.use('/api', votesRouter);
app.use('/api', commentsRouter);
app.use('/api', challengesRouter);
app.use('/api/performance', performanceRouter);

// Health check endpoint
app.get(
  '/api/health',
  asyncHandler(async (req, res) => {
    const healthStatus = await OperationMonitor.getHealthStatus(redis);

    res
      .status(
        healthStatus.status === 'healthy' ? 200 : healthStatus.status === 'degraded' ? 200 : 503
      )
      .json({
        status: 'success',
        data: healthStatus,
      });
  })
);

// Metrics endpoint (for monitoring/debugging)
app.get(
  '/api/metrics',
  asyncHandler(async (req, res) => {
    const hoursBack = parseInt(req.query.hours as string) || 1;
    const metrics = await OperationMonitor.getPerformanceMetrics(redis, hoursBack);

    res.json({
      status: 'success',
      data: metrics,
    });
  })
);

// State integrity check endpoint (for debugging)
app.post(
  '/api/debug/check-integrity/:puzzleId',
  asyncHandler(async (req, res) => {
    const puzzleId = req.params.puzzleId;
    if (!puzzleId) {
      throw ApiError.validation('Puzzle ID is required', 'MISSING_PUZZLE_ID' as any);
    }
    const integrityCheck = await ErrorRecoveryManager.checkStateIntegrity(puzzleId, redis);

    res.json({
      status: 'success',
      data: integrityCheck,
    });
  })
);

// Manual recovery endpoint (for debugging)
app.post(
  '/api/debug/recover/:puzzleId',
  asyncHandler(async (req, res) => {
    const puzzleId = req.params.puzzleId;
    if (!puzzleId) {
      throw ApiError.validation('Puzzle ID is required', 'MISSING_PUZZLE_ID' as any);
    }

    // First check integrity
    const integrityCheck = await ErrorRecoveryManager.checkStateIntegrity(puzzleId, redis);

    if (integrityCheck.isValid) {
      res.json({
        status: 'success',
        data: { message: 'No recovery needed - state is valid' },
      });
      return;
    }

    // Attempt recovery
    const recoveryResult = await ErrorRecoveryManager.attemptAutoRecovery(
      puzzleId,
      integrityCheck.issues,
      redis
    );

    res.json({
      status: recoveryResult.success ? 'success' : 'error',
      data: recoveryResult,
    });
  })
);

// Error handling middleware (must be last)
app.use(errorHandler);

// Get port from environment variable with fallback
const port = process.env.WEBBIT_PORT || 3000;

// Periodic cleanup job
setInterval(
  async () => {
    try {
      await OperationMonitor.cleanupOldMetrics(redis);
    } catch (error) {
      const errorInstance = error instanceof Error ? error : new Error(String(error));
      ErrorLogger.error('Failed to run cleanup job', errorInstance);
    }
  },
  60 * 60 * 1000
); // Run every hour

const server = createServer(app);
server.on('error', (err) => {
  ErrorLogger.error('Server error occurred', err);
  console.error(`server error; ${err.stack}`);
});

server.listen(port, () => {
  ErrorLogger.info('Server started successfully', { port });
  console.log(`http://localhost:${port}`);
});
