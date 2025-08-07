# Nudge Backend API with Redis Cloud

This backend API provides leaderboard functionality for the Nudge habit tracker app using Redis Cloud as the data store.

## Quick Start

### 1. Install Dependencies

```bash
cd backend
npm install
```

### 2. Set up Redis Cloud

1. Go to [Redis Cloud](https://redis.com/redis-enterprise-cloud/) and create a free account
2. Create a new database
3. Note down your connection details:
   - **Endpoint**: `redis-xxxxx.redislabs.com:port`
   - **Username**: Usually `default`
   - **Password**: Your generated password

### 3. Configure Environment Variables

Copy the example environment file and fill in your Redis Cloud details:

```bash
cp .env.example .env
```

Edit `.env` with your Redis Cloud credentials:

```env
# Redis Cloud Configuration
REDIS_URL=redis://default:your-password@your-endpoint.redislabs.com:12345
REDIS_HOST=your-endpoint.redislabs.com
REDIS_PORT=12345
REDIS_PASSWORD=your-password

# Server Configuration
PORT=3000
NODE_ENV=development

# CORS Configuration (add your frontend URLs)
CORS_ORIGIN=http://localhost:8081,exp://192.168.1.100:8081
```

### 4. Start the Server

```bash
# Development mode (auto-restart on changes)
npm run dev

# Production mode
npm start
```

The API will be available at `http://localhost:3000`

### 5. Update Mobile App Configuration

In your mobile app, set the API URL environment variable:

```bash
# For local development
export EXPO_PUBLIC_API_URL=http://localhost:3000

# For production
export EXPO_PUBLIC_API_URL=https://your-production-domain.com
```

## API Endpoints

### Leaderboard Operations

- **POST** `/api/leaderboard/update` - Update user score after habit completion
- **GET** `/api/leaderboard/display` - Get leaderboard display data
- **GET** `/api/leaderboard/rank/:userId` - Get user's comprehensive rankings
- **GET** `/api/leaderboard/user/:userId/stats` - Get detailed user statistics
- **GET** `/api/leaderboard/health` - Health check endpoint

### Example API Calls

#### Update User Score
```bash
curl -X POST http://localhost:3000/api/leaderboard/update \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user_abc123",
    "habitType": "meditation",
    "newStreak": 15,
    "consistencyScore": 85,
    "location": {"state": "GA", "city": "atlanta"}
  }'
```

#### Get Leaderboard
```bash
curl "http://localhost:3000/api/leaderboard/display?habitType=consistency&scope=global&userId=user_abc123"
```

#### Get User Rankings
```bash
curl "http://localhost:3000/api/leaderboard/rank/user_abc123"
```

## Data Structure

### Redis Keys Used

- `leaderboard:meditation:global` - Global meditation streak leaderboard
- `leaderboard:water:global` - Global water habit leaderboard
- `leaderboard:reading:global` - Global reading habit leaderboard
- `leaderboard:consistency:global` - Global consistency score leaderboard
- `leaderboard:meditation:state:GA` - Georgia meditation leaderboard
- `user:user_abc123:stats` - Individual user statistics

### Scoring System

- **Habit Streaks**: `(streak_days * 10) + consistency_percentage`
- **Consistency Score**: Average completion rate over last 30 days

## Production Deployment

### Using Railway (Recommended)

1. Install Railway CLI: `npm install -g @railway/cli`
2. Login: `railway login`
3. Deploy: `railway up`
4. Set environment variables in Railway dashboard

### Using Heroku

1. Install Heroku CLI
2. Create app: `heroku create nudge-api`
3. Set environment variables:
   ```bash
   heroku config:set REDIS_URL=your-redis-cloud-url
   heroku config:set NODE_ENV=production
   ```
4. Deploy: `git push heroku main`

### Environment Variables for Production

```env
NODE_ENV=production
PORT=3000
REDIS_URL=redis://default:password@endpoint.redislabs.com:port
CORS_ORIGIN=https://yourdomain.com,https://app.yourdomain.com
API_RATE_LIMIT_WINDOW_MS=900000
API_RATE_LIMIT_MAX_REQUESTS=100
```

## Monitoring and Maintenance

### Health Checks

- **API Health**: `GET /health`
- **Leaderboard Health**: `GET /api/leaderboard/health`

### Data Cleanup

The API includes automatic cleanup of old leaderboard data. You can also manually trigger cleanup:

```bash
curl -X DELETE http://localhost:3000/api/leaderboard/cleanup
```

### Redis Cloud Dashboard

Monitor your Redis usage, performance, and costs in the Redis Cloud dashboard:
- Memory usage
- Operations per second
- Network I/O
- Key distribution

## Security Features

- **Rate Limiting**: 100 requests per 15 minutes per IP
- **CORS Protection**: Configurable allowed origins
- **Helmet.js**: Security headers
- **Input Validation**: All API endpoints validate input
- **Anonymous Users**: No personal data stored, only anonymous IDs

## Troubleshooting

### Common Issues

1. **Redis Connection Failed**
   - Check your Redis Cloud credentials
   - Verify network connectivity
   - Ensure Redis Cloud database is active

2. **CORS Errors**
   - Add your frontend URL to `CORS_ORIGIN` environment variable
   - For Expo development, include both localhost and your local IP

3. **Rate Limiting**
   - Adjust `API_RATE_LIMIT_MAX_REQUESTS` if needed
   - Use different API keys for different environments

### Debug Mode

Set `NODE_ENV=development` to enable:
- Detailed error messages
- Request logging
- Stack traces

## Cost Optimization

### Redis Cloud Free Tier
- 30MB storage
- 30 connections
- Perfect for testing and small deployments

### Scaling Up
- Monitor memory usage in Redis dashboard
- Consider Redis Cloud paid plans for production
- Implement data retention policies for older leaderboard data

## Support

For issues with:
- **Redis Cloud**: Check Redis Cloud documentation and support
- **API Issues**: Check server logs and health endpoints
- **Mobile App Integration**: Verify API URLs and network connectivity