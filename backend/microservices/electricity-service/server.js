require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const Redis = require('ioredis');
const { v4: uuidv4 } = require('uuid');
const connectors = require('./connectors');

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

// Redis client
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

const VALID_TYPES = ['electricity', 'water', 'gas'];

const PROVIDER_NAMES = {
  electricity: 'City Electricity Board',
  water: 'Municipal Water Authority',
  gas: 'Gas Distribution Corp',
};

/**
 * Deterministic amount based on consumerNo hash (500–5000)
 */
function deterministicAmount(consumerNo) {
  let hash = 0;
  for (let i = 0; i < consumerNo.length; i++) {
    hash = (hash * 31 + consumerNo.charCodeAt(i)) >>> 0;
  }
  return 500 + (hash % 4501);
}

/**
 * Returns current month as "YYYY-MM"
 */
function currentBillMonth() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Returns due date 15 days from now as ISO date string "YYYY-MM-DD"
 */
function dueDateFromNow() {
  const d = new Date();
  d.setDate(d.getDate() + 15);
  return d.toISOString().split('T')[0];
}

// GET /bills/:type/:consumerNo
app.get('/bills/:type/:consumerNo', async (req, res) => {
  const { type, consumerNo } = req.params;

  if (!VALID_TYPES.includes(type)) {
    return res.status(400).json({ success: false, error: 'type must be one of: electricity, water, gas' });
  }

  if (!consumerNo || consumerNo.trim() === '') {
    return res.status(400).json({ success: false, error: 'Consumer number is required' });
  }

  const cacheKey = `bill:${type}:${consumerNo}`;

  try {
    // Check Redis cache
    const cached = await redis.get(cacheKey);
    if (cached) {
      return res.json({ success: true, data: JSON.parse(cached) });
    }

    // Generate deterministic mock bill data
    const billMonth = currentBillMonth();
    const dueDate = dueDateFromNow();
    const amount = deterministicAmount(consumerNo);
    const providerName = PROVIDER_NAMES[type];
    const billId = uuidv4();

    // INSERT into bills with ON CONFLICT DO NOTHING
    const insertResult = await pool.query(
      `INSERT INTO bills (id, consumer_number, utility_type, provider_name, bill_month, due_date, amount, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
       ON CONFLICT (consumer_number, utility_type, bill_month) DO NOTHING
       RETURNING id`,
      [billId, consumerNo, type, providerName, billMonth, dueDate, amount]
    );

    // If conflict occurred, fetch existing record
    let finalBillId = billId;
    if (insertResult.rows.length === 0) {
      const existing = await pool.query(
        `SELECT id FROM bills WHERE consumer_number = $1 AND utility_type = $2 AND bill_month = $3`,
        [consumerNo, type, billMonth]
      );
      if (existing.rows.length > 0) {
        finalBillId = existing.rows[0].id;
      }
    }

    const billData = {
      consumerNumber: consumerNo,
      providerName,
      billMonth,
      dueDate,
      amount,
      status: 'pending',
      billId: finalBillId,
    };

    // Cache in Redis with 300s TTL
    await redis.set(cacheKey, JSON.stringify(billData), 'EX', 300);

    return res.json({ success: true, data: billData });
  } catch (err) {
    console.error('Error fetching bill:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch bill. Please try again.' });
  }
});

// POST /bills/:type/:consumerNo/pay
app.post('/bills/:type/:consumerNo/pay', async (req, res) => {
  const { type, consumerNo } = req.params;

  if (!VALID_TYPES.includes(type)) {
    return res.status(400).json({ success: false, error: 'type must be one of: electricity, water, gas' });
  }

  if (!consumerNo || consumerNo.trim() === '') {
    return res.status(400).json({ success: false, error: 'Consumer number is required' });
  }

  const cacheKey = `bill:${type}:${consumerNo}`;

  try {
    // Look up pending bill in database
    const billResult = await pool.query(
      `SELECT id, amount FROM bills WHERE consumer_number = $1 AND utility_type = $2 AND status = 'pending' LIMIT 1`,
      [consumerNo, type]
    );

    if (billResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'No pending bill found for this consumer number' });
    }

    const bill = billResult.rows[0];
    const transactionId = uuidv4();
    const paymentMethod = (req.body && req.body.paymentMethod) ? req.body.paymentMethod : 'online';
    const paymentDate = new Date().toISOString();

    // INSERT into payments
    await pool.query(
      `INSERT INTO payments (id, bill_id, consumer_number, utility_type, amount, payment_method, transaction_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [uuidv4(), bill.id, consumerNo, type, bill.amount, paymentMethod, transactionId]
    );

    // UPDATE bill status to paid
    await pool.query(
      `UPDATE bills SET status = 'paid' WHERE id = $1`,
      [bill.id]
    );

    // Invalidate Redis cache
    await redis.del(cacheKey);

    const receipt = {
      consumerNumber: consumerNo,
      utilityType: type,
      amountPaid: bill.amount,
      paymentDate,
      transactionId,
      paymentMethod,
    };

    return res.json({ success: true, data: { receipt } });
  } catch (err) {
    console.error('Error processing payment:', err);
    return res.status(500).json({ success: false, error: 'Payment processing failed. Please try again.' });
  }
});

// GET /services — return all service connectors grouped by category
app.get('/services', (req, res) => {
  const categories = {};
  for (const [key, c] of Object.entries(connectors)) {
    if (!categories[c.category]) categories[c.category] = [];
    categories[c.category].push({
      serviceCode: c.serviceCode,
      key,
      name: c.name,
      icon: c.icon,
      estimatedTime: c.estimatedTime,
      transactionFee: c.transactionFee,
      fields: c.fields,
    });
  }
  return res.json({ success: true, data: { categories } });
});

// POST /services/:serviceCode/submit
app.post('/services/:serviceCode/submit', async (req, res) => {
  const { serviceCode } = req.params;
  const connector =
    Object.values(connectors).find((c) => c.serviceCode === serviceCode) ||
    connectors[serviceCode];
  if (!connector) return res.status(404).json({ success: false, error: 'Service not found' });

  const { userId, ...payload } = req.body;
  if (!userId) return res.status(400).json({ success: false, error: 'userId is required' });

  // Validate required fields
  for (const field of connector.fields) {
    if (field.required && !payload[field.name]) {
      return res.status(400).json({ success: false, error: `${field.label} is required` });
    }
  }

  const random6 = Math.random().toString(36).substr(2, 6).toUpperCase();
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const referenceNumber = `SVC-${connector.serviceCode}-${dateStr}-${random6}`;
  const slaDeadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const receipt = connector.simulate(payload);

  try {
    await pool.query(
      `INSERT INTO service_requests (user_id, reference_number, service_code, service_category, payload, sla_deadline, transaction_fee, receipt)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        userId,
        referenceNumber,
        connector.serviceCode,
        connector.category,
        JSON.stringify(payload),
        slaDeadline,
        connector.transactionFee,
        JSON.stringify(receipt),
      ]
    );
  } catch (err) {
    console.error('Error saving service request:', err.message, err.detail);
    return res.status(500).json({ success: false, error: 'Failed to save service request: ' + err.message });
  }

  return res.status(201).json({ success: true, data: { referenceNumber, receipt, slaDeadline } });
});

// GET /services/:serviceCode/status/:refNo
app.get('/services/:serviceCode/status/:refNo', async (req, res) => {
  const { refNo } = req.params;
  try {
    const result = await pool.query(
      'SELECT * FROM service_requests WHERE reference_number = $1',
      [refNo]
    );
    if (!result.rows.length)
      return res.status(404).json({ success: false, error: 'Service request not found' });

    const sr = result.rows[0];
    const stages = ['submitted', 'in-progress', 'completed'];
    const idx = stages.indexOf(sr.status);
    const timeline = stages.map((s, i) => ({
      stage: s,
      label: s.charAt(0).toUpperCase() + s.slice(1),
      completed: i <= idx,
    }));
    return res.json({
      success: true,
      data: { status: sr.status, timeline, slaDeadline: sr.sla_deadline, receipt: sr.receipt },
    });
  } catch (err) {
    console.error('Error fetching service request status:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch service request' });
  }
});

const PORT = process.env.PORT || 3002;

let server;
if (require.main === module) {
  server = app.listen(PORT, () => {
    console.log(`Utility service running on port ${PORT}`);
  });
}

module.exports = { app, pool, redis };
