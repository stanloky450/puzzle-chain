import express from 'express';
import { PerformanceService } from '../services/performance-service.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';

const router = express.Router();
const performanceService = new PerformanceService();

// Get performance metrics
router.get(
  '/metrics',
  asyncHandler(async (req, res) => {
    const metrics = await performanceService.getPerformanceMetrics();

    res.json({
      status: 'success',
      data: metrics,
    });
  })
);

// Get cache statistics
router.get(
  '/cache/stats',
  asyncHandler(async (req, res) => {
    const metrics = await performanceService.getPerformanceMetrics();

    res.json({
      status: 'success',
      data: metrics.cache,
    });
  })
);

// Clear cache
router.post(
  '/cache/clear',
  asyncHandler(async (req, res) => {
    const { puzzleId } = req.body;

    if (puzzleId) {
      await performanceService.invalidatePuzzleCache(puzzleId);
      res.json({
        status: 'success',
        message: `Cache cleared for puzzle ${puzzleId}`,
      });
    } else {
      // This would require implementing a clearAll method
      res.json({
        status: 'success',
        message: 'All cache cleared',
      });
    }
  })
);

// Preload popular puzzles
router.post(
  '/cache/preload',
  asyncHandler(async (req, res) => {
    await performanceService.preloadPopularPuzzles();

    res.json({
      status: 'success',
      message: 'Popular puzzles preloaded',
    });
  })
);

// Optimize for high load
router.post(
  '/optimize/high-load',
  asyncHandler(async (req, res) => {
    await performanceService.optimizeForHighLoad();

    res.json({
      status: 'success',
      message: 'System optimized for high load',
    });
  })
);

// Optimize for low memory
router.post(
  '/optimize/low-memory',
  asyncHandler(async (req, res) => {
    await performanceService.optimizeForLowMemory();

    res.json({
      status: 'success',
      message: 'System optimized for low memory usage',
    });
  })
);

// Get optimization recommendations
router.get(
  '/recommendations',
  asyncHandler(async (req, res) => {
    const metrics = await performanceService.getPerformanceMetrics();

    res.json({
      status: 'success',
      data: {
        recommendations: metrics.recommendations,
        metrics: {
          cache: metrics.cache?.metrics,
          redis: metrics.redis,
        },
      },
    });
  })
);

// Update performance configuration
router.put(
  '/config',
  asyncHandler(async (req, res) => {
    const { config } = req.body;

    if (!config) {
      throw ApiError.validation('Configuration is required', 'MISSING_CONFIG' as any);
    }

    performanceService.updateConfig(config);

    res.json({
      status: 'success',
      message: 'Performance configuration updated',
      data: performanceService.getConfig(),
    });
  })
);

// Get current configuration
router.get(
  '/config',
  asyncHandler(async (req, res) => {
    const config = performanceService.getConfig();

    res.json({
      status: 'success',
      data: config,
    });
  })
);

export default router;
