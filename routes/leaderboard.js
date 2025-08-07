const express = require('express');
const router = express.Router();
const LeaderboardModel = require('../models/leaderboard');

// Initialize leaderboard model
let leaderboard = null;

// Initialize leaderboard after Redis connection
const initLeaderboard = async () => {
  if (!leaderboard) {
    leaderboard = new LeaderboardModel();
    await leaderboard.init();
  }
  return leaderboard;
};

/**
 * POST /api/leaderboard/update
 * Update user's leaderboard score after habit completion
 */
router.post('/update', async (req, res) => {
  try {
    const { userId, habitType, newStreak, consistencyScore, location } = req.body;

    // Validate required fields
    if (!userId || !habitType || typeof newStreak !== 'number') {
      return res.status(400).json({
        error: 'Missing required fields: userId, habitType, newStreak'
      });
    }

    // Calculate score based on streak and consistency
    const score = (newStreak * 10) + (consistencyScore || 0);

    // Initialize and update leaderboard
    const leaderboardModel = await initLeaderboard();
    await leaderboardModel.updateUserScore(userId, habitType, score, location);

    res.json({
      success: true,
      message: 'Leaderboard updated successfully',
      data: {
        userId,
        habitType,
        score,
        location
      }
    });
  } catch (error) {
    console.error('Error updating leaderboard:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to update leaderboard'
    });
  }
});

/**
 * GET /api/leaderboard/display
 * Get leaderboard display data
 */
router.get('/display', async (req, res) => {
  try {
    const { habitType = 'consistency', scope = 'global', userId, limit = 10 } = req.query;

    // Initialize and get leaderboard data
    const leaderboardModel = await initLeaderboard();
    const leaderboardData = await leaderboardModel.getLeaderboard(habitType, scope, parseInt(limit));

    // Get user's rank if userId provided
    let userRank = null;
    let totalPlayers = 0;

    if (userId) {
      const rankData = await leaderboardModel.getUserRank(userId, habitType, scope);
      userRank = rankData.rank;
      totalPlayers = rankData.total;

      // Mark user in leaderboard if they're in top results
      leaderboardData.forEach(entry => {
        if (entry.userId === userId) {
          entry.isCurrentUser = true;
          entry.displayId = 'You';
        }
      });
    }

    res.json({
      leaderboard: leaderboardData,
      userRank,
      totalPlayers,
      habitType,
      scope,
      lastUpdated: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error getting leaderboard display:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to get leaderboard data'
    });
  }
});

/**
 * GET /api/leaderboard/rank/:userId
 * Get comprehensive user rankings
 */
router.get('/rank/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({
        error: 'Missing required parameter: userId'
      });
    }

    // Initialize leaderboard if needed
    await initLeaderboard();

    // Get user rankings across all habit types
    const rankings = await leaderboard.getUserRankings(userId);

    res.json({
      userId,
      rankings,
      lastUpdated: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error getting user rankings:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to get user rankings'
    });
  }
});

/**
 * GET /api/leaderboard/user/:userId/stats
 * Get user's detailed leaderboard statistics
 */
router.get('/user/:userId/stats', async (req, res) => {
  try {
    const { userId } = req.params;
    const { habitType } = req.query;

    if (!userId) {
      return res.status(400).json({
        error: 'Missing required parameter: userId'
      });
    }

    if (habitType) {
      // Get stats for specific habit type
      const [globalRank, stateRank, score] = await Promise.all([
        leaderboard.getUserRank(userId, habitType, 'global'),
        leaderboard.getUserRank(userId, habitType, 'state:GA'),
        leaderboard.getUserScore(userId, habitType)
      ]);

      res.json({
        userId,
        habitType,
        global: globalRank,
        state: stateRank,
        currentScore: score,
        lastUpdated: new Date().toISOString()
      });
    } else {
      // Get comprehensive rankings
      const rankings = await leaderboard.getUserRankings(userId);
      res.json({
        userId,
        rankings,
        lastUpdated: new Date().toISOString()
      });
    }
  } catch (error) {
    console.error('Error getting user stats:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to get user statistics'
    });
  }
});

/**
 * DELETE /api/leaderboard/clear
 * Admin endpoint to clear ALL leaderboard data (for testing/reset)
 */
router.delete('/clear', async (req, res) => {
  try {
    const leaderboardModel = await initLeaderboard();
    const clearedCount = await leaderboardModel.clearAllData();
    res.json({
      success: true,
      message: `Cleared all leaderboard data (${clearedCount} keys removed)`,
      keysCleared: clearedCount
    });
  } catch (error) {
    console.error('Error clearing all data:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to clear leaderboard data'
    });
  }
});

/**
 * DELETE /api/leaderboard/cleanup
 * Admin endpoint to clean up old leaderboard data
 */
router.delete('/cleanup', async (req, res) => {
  try {
    await leaderboard.cleanupOldData();
    res.json({
      success: true,
      message: 'Leaderboard cleanup completed'
    });
  } catch (error) {
    console.error('Error during cleanup:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Failed to cleanup leaderboard data'
    });
  }
});

/**
 * GET /api/leaderboard/health
 * Health check endpoint
 */
router.get('/health', async (req, res) => {
  try {
    const redisClient = require('../config/redis');
    const isRedisConnected = redisClient.isReady();
    
    res.json({
      status: 'healthy',
      redis: isRedisConnected ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

module.exports = router;