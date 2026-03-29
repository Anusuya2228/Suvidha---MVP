require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const Redis = require('ioredis');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'suvidha',
  user: process.env.DB_USER || 'suvidha_user',
  password: process.env.DB_PASSWORD || 'suvidha_pass',
});

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

const CHALLENGES = ['blink_eyes', 'turn_head_left', 'turn_head_right'];
const MAX_ATTEMPTS = 3;
const COOLDOWN_TTL = 600; // 10 minutes
const SESSION_TTL = 300;  // 5 minutes

// POST /kyc/session
app.post('/kyc/session', async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) {
      return res.status(400).json({ success: false, error: 'userId is required' });
    }

    // Check cooldown
    const cooldown = await redis.get(`kyc:cooldown:${userId}`);
    if (cooldown) {
      return res.status(429).json({ success: false, error: 'Cooldown active. Please wait before retrying.' });
    }

    const sessionId = uuidv4();
    const challenge = CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)];

    await redis.setex(`kyc:session:${sessionId}`, SESSION_TTL, JSON.stringify({
      userId,
      challenge,
      livenessPassed: false,
    }));

    return res.status(201).json({ success: true, data: { sessionId, challenge } });
  } catch (err) {
    console.error('Error creating KYC session:', err);
    return res.status(500).json({ success: false, error: 'Failed to create KYC session' });
  }
});

// POST /kyc/liveness
app.post('/kyc/liveness', async (req, res) => {
  try {
    const { sessionId, result } = req.body;
    if (!sessionId || !result) {
      return res.status(400).json({ success: false, error: 'sessionId and result are required' });
    }

    const sessionData = await redis.get(`kyc:session:${sessionId}`);
    if (!sessionData) {
      return res.status(404).json({ success: false, error: 'Session not found or expired' });
    }

    const session = JSON.parse(sessionData);
    const { userId } = session;

    // Check cooldown
    const cooldown = await redis.get(`kyc:cooldown:${userId}`);
    if (cooldown) {
      return res.status(429).json({ success: false, error: 'Cooldown active. Please wait before retrying.' });
    }

    const passed = result === 'passed';

    if (passed) {
      session.livenessPassed = true;
      await redis.setex(`kyc:session:${sessionId}`, SESSION_TTL, JSON.stringify(session));
      await redis.del(`kyc:attempts:${sessionId}`);
      return res.json({ success: true, data: { passed: true, attemptsRemaining: MAX_ATTEMPTS } });
    }

    // Increment failure attempts
    const attempts = await redis.incr(`kyc:attempts:${sessionId}`);
    await redis.expire(`kyc:attempts:${sessionId}`, SESSION_TTL);
    const attemptsRemaining = Math.max(0, MAX_ATTEMPTS - attempts);

    if (attempts >= MAX_ATTEMPTS) {
      await redis.setex(`kyc:cooldown:${userId}`, COOLDOWN_TTL, '1');
    }

    return res.json({ success: true, data: { passed: false, attemptsRemaining } });
  } catch (err) {
    console.error('Error processing liveness check:', err);
    return res.status(500).json({ success: false, error: 'Failed to process liveness check' });
  }
});

// POST /kyc/submit
app.post('/kyc/submit', async (req, res) => {
  try {
    const { sessionId, documentType, documentImageBase64 } = req.body;
    if (!sessionId || !documentType || !documentImageBase64) {
      return res.status(400).json({ success: false, error: 'sessionId, documentType, and documentImageBase64 are required' });
    }

    const sessionData = await redis.get(`kyc:session:${sessionId}`);
    if (!sessionData) {
      return res.status(404).json({ success: false, error: 'Session not found or expired' });
    }

    const session = JSON.parse(sessionData);
    if (!session.livenessPassed) {
      return res.status(400).json({ success: false, error: 'Liveness check not passed' });
    }

    const { userId } = session;
    const kycReferenceId = `KYC-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    const documentImageUrl = `data:image/jpeg;base64,${documentImageBase64.substring(0, 20)}...`;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      await client.query(
        `INSERT INTO kyc_records (user_id, kyc_reference_id, document_type, document_image_url, liveness_result, status)
         VALUES ($1, $2, $3, $4, 'passed', 'pending_review')`,
        [userId, kycReferenceId, documentType, documentImageUrl]
      );

      await client.query(
        `UPDATE users SET kyc_status = 'pending_review' WHERE id = $1`,
        [userId]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    await redis.del(`kyc:session:${sessionId}`);

    return res.status(201).json({ success: true, data: { kycReferenceId, status: 'pending_review' } });
  } catch (err) {
    console.error('Error submitting KYC:', err);
    return res.status(500).json({ success: false, error: 'Failed to submit KYC' });
  }
});

// GET /kyc/status/:userId
app.get('/kyc/status/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const result = await pool.query(
      `SELECT id, kyc_reference_id, status, submitted_at
       FROM kyc_records
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId]
    );

    if (result.rows.length === 0) {
      return res.json({ success: true, data: { status: 'not_started', kycReferenceId: null, submittedAt: null } });
    }

    const record = result.rows[0];
    return res.json({
      success: true,
      data: {
        status: record.status,
        kycReferenceId: record.kyc_reference_id,
        submittedAt: record.submitted_at,
      },
    });
  } catch (err) {
    console.error('Error fetching KYC status:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch KYC status' });
  }
});

// PATCH /kyc/:kycId/review
app.patch('/kyc/:kycId/review', async (req, res) => {
  try {
    const { kycId } = req.params;
    const { status, reviewerId } = req.body;

    if (!status || !['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, error: 'status must be approved or rejected' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const result = await client.query(
        `UPDATE kyc_records
         SET status = $1, reviewer_id = $2, reviewed_at = NOW(), updated_at = NOW()
         WHERE id = $3
         RETURNING *`,
        [status, reviewerId || null, kycId]
      );

      if (result.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, error: 'KYC record not found' });
      }

      const kyc = result.rows[0];

      await client.query(
        `UPDATE users SET kyc_status = $1 WHERE id = $2`,
        [status, kyc.user_id]
      );

      await client.query('COMMIT');
      return res.json({ success: true, data: { kyc } });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Error reviewing KYC:', err);
    return res.status(500).json({ success: false, error: 'Failed to review KYC' });
  }
});

const PORT = process.env.PORT || 3005;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`KYC service running on port ${PORT}`);
  });
}

module.exports = { app, pool };
