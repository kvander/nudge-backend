const redisClient = require('../config/redis');

class LeaderboardModel {
  constructor() {
    this.redis = null;
  }

  /**
   * Initialize Redis client
   */
  async init() {
    this.redis = redisClient.getClient();
    return this;
  }

  /**
   * Get Redis client, ensuring connection
   */
  getRedis() {
    if (!this.redis) {
      this.redis = redisClient.getClient();
    }
    return this.redis;
  }

  /**
   * Get leaderboard key for a specific category and scope
   */
  getLeaderboardKey(habitType, scope = 'global') {
    return `leaderboard:${habitType}:${scope}`;
  }

  /**
   * Get user stats key
   */
  getUserStatsKey(userId) {
    return `user:${userId}:stats`;
  }

  /**
   * Update user's leaderboard score
   */
  async updateUserScore(userId, habitType, score, location = null) {
    try {
      const redis = this.getRedis();
      if (!redis) {
        throw new Error('Redis client not available');
      }
      
      const multi = redis.multi();
      
      // Update global leaderboard
      const globalKey = this.getLeaderboardKey(habitType, 'global');
      multi.zAdd(globalKey, { score, value: userId });
      
      // Update regional leaderboard if location provided
      if (location) {
        const regionalKey = this.getLeaderboardKey(habitType, `state:${location.state}`);
        multi.zAdd(regionalKey, { score, value: userId });
      }
      
      // Update user stats
      const userStatsKey = this.getUserStatsKey(userId);
      const userStats = {
        userId,
        habitType,
        score,
        location: location ? JSON.stringify(location) : null,
        lastUpdated: new Date().toISOString()
      };
      multi.hSet(userStatsKey, userStats);
      
      // Set expiration for leaderboards (7 days)
      multi.expire(globalKey, 604800);
      if (location) {
        const regionalKey = this.getLeaderboardKey(habitType, `state:${location.state}`);
        multi.expire(regionalKey, 604800);
      }
      multi.expire(userStatsKey, 604800);
      
      await multi.exec();
      
      return true;
    } catch (error) {
      console.error('Error updating user score:', error);
      throw error;
    }
  }

  /**
   * Get leaderboard rankings
   */
  async getLeaderboard(habitType, scope = 'global', limit = 10) {
    try {
      const redis = this.getRedis();
      if (!redis) {
        throw new Error('Redis client not available');
      }
      
      const key = this.getLeaderboardKey(habitType, scope);
      
      // Get top players with scores (descending order)
      const results = await redis.zRangeWithScores(key, 0, limit - 1, { REV: true });
      
      return results.map((result, index) => ({
        rank: index + 1,
        userId: result.value,
        score: result.score,
        displayId: `Player #${index + 1}`
      }));
    } catch (error) {
      console.error('Error getting leaderboard:', error);
      throw error;
    }
  }

  /**
   * Get user's rank and percentile
   */
  async getUserRank(userId, habitType, scope = 'global') {
    try {
      const redis = this.getRedis();
      if (!redis) {
        throw new Error('Redis client not available');
      }
      
      const key = this.getLeaderboardKey(habitType, scope);
      
      // Get user's rank (0-based, so add 1)
      const rank = await redis.zRevRank(key, userId);
      if (rank === null) {
        return { rank: null, total: 0, percentile: null };
      }
      
      // Get total number of players
      const total = await redis.zCard(key);
      
      // Calculate percentile
      const percentile = total > 0 ? Math.round((1 - rank / total) * 100) : null;
      
      return {
        rank: rank + 1, // Convert to 1-based ranking
        total,
        percentile
      };
    } catch (error) {
      console.error('Error getting user rank:', error);
      throw error;
    }
  }

  /**
   * Get user's score for a habit type
   */
  async getUserScore(userId, habitType) {
    try {
      const key = this.getLeaderboardKey(habitType, 'global');
      const score = await this.redis.zScore(key, userId);
      return score || 0;
    } catch (error) {
      console.error('Error getting user score:', error);
      throw error;
    }
  }

  /**
   * Get comprehensive user rankings across all habit types
   */
  async getUserRankings(userId) {
    try {
      const habitTypes = ['meditation', 'water', 'reading', 'exercise', 'consistency'];
      const rankings = {};
      
      for (const habitType of habitTypes) {
        const [globalRank, stateRank] = await Promise.all([
          this.getUserRank(userId, habitType, 'global'),
          this.getUserRank(userId, habitType, 'state:GA') // TODO: Use user's actual state
        ]);
        
        const currentScore = await this.getUserScore(userId, habitType);
        
        rankings[habitType] = {
          globalRank: globalRank.rank,
          globalTotal: globalRank.total,
          globalPercentile: globalRank.percentile,
          stateRank: stateRank.rank,
          stateTotal: stateRank.total,
          statePercentile: stateRank.percentile,
          currentScore
        };
      }
      
      return rankings;
    } catch (error) {
      console.error('Error getting user rankings:', error);
      throw error;
    }
  }

  /**
   * Clear all leaderboard data (for testing/reset purposes)
   */
  async clearAllData() {
    try {
      const redis = this.getRedis();
      if (!redis) {
        throw new Error('Redis client not available');
      }
      
      // Define known habit types and scopes to clear
      const habitTypes = ['meditation', 'water', 'reading', 'exercise', 'consistency'];
      const scopes = ['global', 'state:GA', 'state:CA', 'state:NY', 'state:TX', 'state:FL'];
      
      const keysToDelete = [];
      
      // Generate all possible leaderboard keys
      for (const habitType of habitTypes) {
        for (const scope of scopes) {
          keysToDelete.push(this.getLeaderboardKey(habitType, scope));
        }
      }
      
      // Note: We can't easily clear all user stats without the keys command
      // But user stats have TTL and will expire automatically
      
      let deletedCount = 0;
      
      // Delete in batches to avoid overwhelming Redis
      for (let i = 0; i < keysToDelete.length; i += 10) {
        const batch = keysToDelete.slice(i, i + 10);
        const existingKeys = [];
        
        // Check which keys exist before trying to delete
        for (const key of batch) {
          const exists = await redis.exists(key);
          if (exists) {
            existingKeys.push(key);
          }
        }
        
        if (existingKeys.length > 0) {
          await redis.del(existingKeys);
          deletedCount += existingKeys.length;
        }
      }
      
      console.log(`Cleared ${deletedCount} leaderboard keys from Redis`);
      return deletedCount;
    } catch (error) {
      console.error('Error clearing all data:', error);
      throw error;
    }
  }

  /**
   * Clean up old leaderboard data
   */
  async cleanupOldData() {
    try {
      const pattern = 'leaderboard:*';
      const keys = await this.redis.keys(pattern);
      
      for (const key of keys) {
        // Remove entries older than 30 days
        const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
        await this.redis.zRemRangeByScore(key, 0, thirtyDaysAgo);
      }
      
      console.log(`Cleaned up ${keys.length} leaderboard keys`);
    } catch (error) {
      console.error('Error cleaning up old data:', error);
    }
  }
}

module.exports = LeaderboardModel;