require('dotenv').config();

const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const Redis = require('ioredis');
const axios = require('axios');
const crypto = require('crypto');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { default: RedisStore } = require('rate-limit-redis');

const app = express();
app.use(cors());
app.use(express.json());
app.use(cookieParser());

// PostgreSQL pool
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'suvidha',
  user: process.env.DB_USER || 'suvidha_user',
  password: process.env.DB_PASSWORD || 'suvidha_pass',
});

// Redis client
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

const JWT_SECRET = process.env.JWT_SECRET || 'suvidha_jwt_secret_dev';

// Rate limiter: 100 req/min per IP for public auth endpoints
const authRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisStore({
    sendCommand: (...args) => redis.call(...args),
  }),
  handler: (req, res) => {
    const retryAfter = Math.ceil(req.rateLimit.resetTime / 1000 - Date.now() / 1000);
    res.set('Retry-After', String(retryAfter > 0 ? retryAfter : 60));
    return res.status(429).json({
      success: false,
      error: 'Too many requests. Please try again later.',
    });
  },
});

// Helper: generate and store refresh token, set cookie
async function issueRefreshToken(res, userId) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(rawToken).digest('hex');

  await redis.set(`refresh:${userId}`, hash, 'EX', 604800);
  await redis.set(`refresh_user:${hash}`, userId, 'EX', 604800);

  res.cookie('refresh_token', rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return rawToken;
}

// POST /auth/send-otp
app.post('/auth/send-otp', authRateLimiter, async (req, res) => {
  try {
    const { mobile } = req.body;

    if (!mobile || !/^\d{10}$/.test(mobile)) {
      return res.status(400).json({
        success: false,
        error: 'Mobile number must be exactly 10 digits',
      });
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    await redis.set(`otp:${mobile}`, otp, 'EX', 300);

    if (process.env.MSG91_API_KEY) {
      // Production: deliver via MSG91
      const msg91Url = `https://api.msg91.com/api/v5/otp?template_id=${process.env.MSG91_TEMPLATE_ID}&mobile=91${mobile}&authkey=${process.env.MSG91_API_KEY}`;
      try {
        const response = await axios.get(msg91Url, { timeout: 5000 });
        console.log(`[MSG91] OTP send status for ${mobile}: ${response.data?.type}`);
      } catch (err) {
        console.error(`[MSG91] OTP delivery failed for ${mobile}:`, err.message);
        return res.status(503).json({
          success: false,
          error: 'OTP delivery failed. Please try again.',
        });
      }

      return res.status(200).json({
        success: true,
        data: { message: 'OTP sent successfully' },
      });
    }

    // Dev mode: include OTP in response
    console.log(`[DEV] OTP for ${mobile}: ${otp}`);
    return res.status(200).json({
      success: true,
      data: { message: 'OTP sent successfully', dev_otp: otp },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// POST /auth/verify-otp
app.post('/auth/verify-otp', authRateLimiter, async (req, res) => {
  try {
    const { mobile, otp } = req.body;

    if (!mobile || !otp) {
      return res.status(400).json({
        success: false,
        error: 'mobile and otp are required',
      });
    }

    const storedOtp = await redis.get(`otp:${mobile}`);

    if (!storedOtp || storedOtp !== String(otp)) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired OTP',
      });
    }

    // Delete OTP to prevent reuse
    await redis.del(`otp:${mobile}`);

    // Upsert user
    const result = await pool.query(
      `INSERT INTO users (mobile) VALUES ($1)
       ON CONFLICT (mobile) DO UPDATE SET updated_at = NOW()
       RETURNING id`,
      [mobile]
    );
    const userId = result.rows[0].id;

    // Short-lived JWT (15 min)
    const token = jwt.sign({ userId, mobile }, JWT_SECRET, { expiresIn: '15m' });

    // Issue refresh token cookie
    await issueRefreshToken(res, userId);

    return res.status(200).json({
      success: true,
      data: { token, userId, mobile },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// POST /auth/refresh
app.post('/auth/refresh', async (req, res) => {
  try {
    const rawToken = req.cookies.refresh_token;
    if (!rawToken) {
      return res.status(401).json({ success: false, error: 'Refresh token missing' });
    }

    const hash = crypto.createHash('sha256').update(rawToken).digest('hex');

    // Look up userId from hash
    const userId = await redis.get(`refresh_user:${hash}`);
    if (!userId) {
      res.clearCookie('refresh_token');
      return res.status(401).json({ success: false, error: 'Invalid or expired refresh token' });
    }

    // Verify stored hash matches
    const storedHash = await redis.get(`refresh:${userId}`);
    if (!storedHash || storedHash !== hash) {
      res.clearCookie('refresh_token');
      return res.status(401).json({ success: false, error: 'Invalid or expired refresh token' });
    }

    // Delete old keys
    await redis.del(`refresh:${userId}`);
    await redis.del(`refresh_user:${hash}`);

    // Fetch mobile for JWT payload
    const userResult = await pool.query('SELECT mobile FROM users WHERE id = $1', [userId]);
    if (!userResult.rows.length) {
      res.clearCookie('refresh_token');
      return res.status(401).json({ success: false, error: 'User not found' });
    }
    const { mobile } = userResult.rows[0];

    // Issue new JWT and rotate refresh token
    const token = jwt.sign({ userId, mobile }, JWT_SECRET, { expiresIn: '15m' });
    await issueRefreshToken(res, userId);

    return res.status(200).json({
      success: true,
      data: { token },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// POST /auth/logout
app.post('/auth/logout', async (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: 'Authorization header missing' });
    }

    const token = authHeader.slice(7);
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ success: false, error: 'Invalid or expired token' });
    }

    const { userId } = decoded;

    // Clean up refresh token if present
    const rawToken = req.cookies.refresh_token;
    if (rawToken) {
      const hash = crypto.createHash('sha256').update(rawToken).digest('hex');
      await redis.del(`refresh_user:${hash}`);
    }
    await redis.del(`refresh:${userId}`);

    // Store logout timestamp so old JWTs are rejected
    await redis.set(`logout:${userId}`, String(decoded.iat), 'EX', 604800);

    res.clearCookie('refresh_token');

    return res.status(200).json({
      success: true,
      data: { message: 'Logged out successfully' },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

// GET /auth/verify-token
app.get('/auth/verify-token', async (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: 'Authorization header missing' });
    }

    const token = authHeader.slice(7);

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ success: false, error: 'Invalid or expired token' });
    }

    // Check if token was issued before logout
    const logoutTimestamp = await redis.get(`logout:${decoded.userId}`);
    if (logoutTimestamp && decoded.iat < parseInt(logoutTimestamp, 10)) {
      return res.status(401).json({
        success: false,
        error: 'Session invalidated. Please log in again.',
      });
    }

    return res.status(200).json({
      success: true,
      data: { userId: decoded.userId, mobile: decoded.mobile, exp: decoded.exp },
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

const PORT = process.env.PORT || 3001;

let server;
if (require.main === module) {
  server = app.listen(PORT, () => {
    console.log(`Auth service running on port ${PORT}`);
  });
}

module.exports = { app, pool, redis };
