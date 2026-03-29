require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// PostgreSQL pool
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'suvidha',
  user: process.env.DB_USER || 'suvidha_user',
  password: process.env.DB_PASSWORD || 'suvidha_pass',
});

// Ensure uploads directory exists
const UPLOADS_DIR = './uploads';
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];

// Multer: memory storage, 5MB limit, JPEG/JPG/PNG/GIF only
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Photo must be JPEG, JPG, PNG, or GIF'));
    }
  },
});

const GRIEVANCE_TYPES = [
  'Street Light Issue',
  'Road Damage',
  'Water Supply Problem',
  'Garbage Collection',
  'Sewage Problem',
  'Electricity Outage',
  'Park Maintenance',
  'Noise Complaint',
  'Illegal Construction',
  'Other',
];

const VALID_STATUSES = ['submitted', 'in-progress', 'resolved'];

// GET /grievances/types
app.get('/grievances/types', (req, res) => {
  return res.json({ success: true, data: { types: GRIEVANCE_TYPES } });
});

// GET /grievances/user/:userId — must come before /grievances/:id
app.get('/grievances/user/:userId', async (req, res) => {
  const { userId } = req.params;
  const limit = parseInt(req.query.limit) || 5;

  try {
    const result = await pool.query(
      `SELECT * FROM grievances WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [userId, limit]
    );
    return res.json({ success: true, data: { grievances: result.rows } });
  } catch (err) {
    console.error('Error fetching user grievances:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch grievances' });
  }
});

// POST /grievances
app.post('/grievances', (req, res, next) => {
  upload.single('photo')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, error: 'Photo must not exceed 5 MB' });
      }
      return res.status(400).json({ success: false, error: err.message });
    }
    next();
  });
}, async (req, res) => {
  const { userId, type, description, location } = req.body;

  if (!userId || !type || !description) {
    return res.status(400).json({ success: false, error: 'userId, type, and description are required' });
  }

  let photoUrl = null;

  if (req.file) {
    // Validate MIME type
    if (!ALLOWED_MIME_TYPES.includes(req.file.mimetype)) {
      return res.status(400).json({ success: false, error: 'Photo must be JPEG, JPG, PNG, or GIF' });
    }
    // Validate size
    if (req.file.size > 5 * 1024 * 1024) {
      return res.status(400).json({ success: false, error: 'Photo must not exceed 5 MB' });
    }
    // Save to disk
    const filename = `${Date.now()}-${req.file.originalname}`;
    const filepath = path.join(UPLOADS_DIR, filename);
    fs.writeFileSync(filepath, req.file.buffer);
    photoUrl = filepath;
  }

  const referenceNumber = `GRV-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;

  try {
    const result = await pool.query(
      `INSERT INTO grievances (user_id, reference_number, type, description, location, photo_url)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [userId, referenceNumber, type, description, location || null, photoUrl]
    );

    const grievanceId = result.rows[0].id;

    // After INSERT, try AI categorization (fire-and-forget, don't fail if AI is down)
    try {
      const axios = require('axios');
      const AI_URL = process.env.AI_SERVICE_URL || 'http://ai-service:3004';
      const catRes = await axios.post(`${AI_URL}/ai/categorize`, { description }, { timeout: 5000 });
      if (catRes.data?.data?.confidence >= 0.8) {
        await pool.query(
          `UPDATE grievances SET department = $1, ai_confidence = $2, sla_deadline = NOW() + INTERVAL '7 days' WHERE id = $3`,
          [catRes.data.data.department, catRes.data.data.confidence, grievanceId]
        );
      } else {
        await pool.query(`UPDATE grievances SET sla_deadline = NOW() + INTERVAL '7 days' WHERE id = $1`, [grievanceId]);
      }
    } catch (e) {
      // AI service unavailable — just set SLA deadline
      try { await pool.query(`UPDATE grievances SET sla_deadline = NOW() + INTERVAL '7 days' WHERE id = $1`, [grievanceId]); } catch {}
    }

    return res.status(201).json({
      success: true,
      data: {
        referenceNumber,
        qrCodeUrl: `https://suvidha.gov.in/track/${grievanceId}`,
        grievanceId,
      },
    });
  } catch (err) {
    console.error('Error submitting grievance:', err);
    return res.status(500).json({ success: false, error: 'Failed to submit grievance' });
  }
});

// GET /grievances/:id
app.get('/grievances/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const grievanceResult = await pool.query(
      `SELECT * FROM grievances WHERE id = $1`,
      [id]
    );

    if (grievanceResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Grievance not found' });
    }

    const grievance = grievanceResult.rows[0];

    const commentsResult = await pool.query(
      `SELECT * FROM grievance_comments WHERE grievance_id = $1 ORDER BY created_at DESC`,
      [id]
    );

    const stages = ['submitted', 'in-progress', 'resolved'];
    const currentIndex = stages.indexOf(grievance.status);
    const timeline = [
      { stage: 'submitted', label: 'Submitted', completed: currentIndex >= 0 },
      { stage: 'in-progress', label: 'In Review', completed: currentIndex >= 1 },
      { stage: 'resolved', label: 'Resolved', completed: currentIndex >= 2 },
    ];

    return res.json({
      success: true,
      data: {
        grievance,
        timeline,
        comments: commentsResult.rows,
      },
    });
  } catch (err) {
    console.error('Error fetching grievance:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch grievance' });
  }
});

// PATCH /grievances/:id/status
app.patch('/grievances/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status, comment } = req.body;

  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({ success: false, error: 'Invalid status value' });
  }

  try {
    const resolvedAt = status === 'resolved' ? 'NOW()' : 'NULL';
    const result = await pool.query(
      `UPDATE grievances
       SET status = $1, resolved_at = ${resolvedAt}, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [status, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Grievance not found' });
    }

    const grievance = result.rows[0];

    if (comment) {
      await pool.query(
        `INSERT INTO grievance_comments (grievance_id, comment) VALUES ($1, $2)`,
        [id, comment]
      );
    }

    // After update, trigger notification (fire-and-forget)
    if (status === 'in-progress' || status === 'resolved') {
      try {
        const axios = require('axios');
        const NOTIF_URL = process.env.NOTIFICATION_SERVICE_URL || 'http://notification-service:3006';
        const statusLabel = status === 'in-progress' ? 'In Review' : 'Resolved';
        await axios.post(`${NOTIF_URL}/notifications/send`, {
          userId: grievance.user_id,
          title: `Grievance Update — ${grievance.reference_number}`,
          body: `Your grievance is now ${statusLabel}.`,
          url: `/track?ref=${grievance.reference_number}`,
          referenceNumber: grievance.reference_number,
        }, { timeout: 3000 });
      } catch (e) { /* notification service unavailable */ }
    }

    return res.json({ success: true, data: { grievance } });
  } catch (err) {
    console.error('Error updating grievance status:', err);
    return res.status(500).json({ success: false, error: 'Failed to update grievance status' });
  }
});

const PORT = process.env.PORT || 3003;

let server;
if (require.main === module) {
  server = app.listen(PORT, () => {
    console.log(`Grievance service running on port ${PORT}`);
  });
}

module.exports = { app, pool };
