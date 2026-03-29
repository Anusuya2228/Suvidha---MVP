require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'suvidha',
  user: process.env.DB_USER || 'suvidha_user',
  password: process.env.DB_PASSWORD || 'suvidha_pass',
});

// POST /analytics/event
app.post('/analytics/event', async (req, res) => {
  try {
    const { userId, eventType, serviceCode, metadata } = req.body;
    if (!eventType) {
      return res.status(400).json({ success: false, error: 'eventType is required' });
    }

    await pool.query(
      `INSERT INTO analytics_events (user_id, event_type, service_code, metadata)
       VALUES ($1, $2, $3, $4)`,
      [userId || null, eventType, serviceCode || null, metadata ? JSON.stringify(metadata) : null]
    );

    return res.status(201).json({ success: true, data: { recorded: true } });
  } catch (err) {
    console.error('Error recording event:', err);
    return res.status(500).json({ success: false, error: 'Failed to record event' });
  }
});

// GET /analytics/metrics/realtime
app.get('/analytics/metrics/realtime', async (req, res) => {
  try {
    const dauResult = await pool.query(
      `SELECT COUNT(DISTINCT user_id) AS dau
       FROM analytics_events
       WHERE created_at >= CURRENT_DATE`
    );

    const txResult = await pool.query(
      `SELECT COUNT(*) AS total
       FROM service_requests
       WHERE created_at >= NOW() - INTERVAL '24 hours'`
    );

    const hourlyResult = await pool.query(
      `SELECT date_trunc('hour', created_at) AS hour, COUNT(*) AS count
       FROM service_requests
       WHERE created_at >= NOW() - INTERVAL '24 hours'
       GROUP BY hour
       ORDER BY hour ASC`
    );

    return res.json({
      success: true,
      data: {
        dau: parseInt(dauResult.rows[0].dau),
        totalTransactions24h: parseInt(txResult.rows[0].total),
        transactionsPerHour: hourlyResult.rows.map(r => ({
          hour: r.hour,
          count: parseInt(r.count),
        })),
      },
    });
  } catch (err) {
    console.error('Error fetching realtime metrics:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch realtime metrics' });
  }
});

// GET /analytics/metrics/dau-mau
app.get('/analytics/metrics/dau-mau', async (req, res) => {
  try {
    const { from, to } = req.query;
    const fromDate = from || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const toDate = to || new Date().toISOString().split('T')[0];

    const dauResult = await pool.query(
      `SELECT DATE(created_at) AS date, COUNT(DISTINCT user_id) AS dau
       FROM analytics_events
       WHERE created_at BETWEEN $1 AND $2::date + INTERVAL '1 day'
       GROUP BY DATE(created_at)
       ORDER BY date ASC`,
      [fromDate, toDate]
    );

    const mauResult = await pool.query(
      `SELECT DATE_TRUNC('month', created_at) AS month, COUNT(DISTINCT user_id) AS mau
       FROM analytics_events
       WHERE created_at BETWEEN $1 AND $2::date + INTERVAL '1 day'
       GROUP BY month
       ORDER BY month ASC`,
      [fromDate, toDate]
    );

    return res.json({
      success: true,
      data: {
        dau: dauResult.rows.map(r => ({ date: r.date, dau: parseInt(r.dau) })),
        mau: mauResult.rows.map(r => ({ month: r.month, mau: parseInt(r.mau) })),
      },
    });
  } catch (err) {
    console.error('Error fetching DAU/MAU:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch DAU/MAU metrics' });
  }
});

// GET /analytics/metrics/sla
app.get('/analytics/metrics/sla', async (req, res) => {
  try {
    const { department } = req.query;

    let query = `
      SELECT
        COALESCE(department, 'Unassigned') AS department,
        COUNT(*) AS total,
        COUNT(*) FILTER (
          WHERE resolved_at IS NOT NULL
            AND resolved_at - created_at <= INTERVAL '7 days'
        ) AS compliant
      FROM grievances
    `;
    const params = [];

    if (department) {
      query += ` WHERE department = $1`;
      params.push(department);
    }

    query += ` GROUP BY department ORDER BY department`;

    const result = await pool.query(query, params);

    const byDepartment = result.rows.map(r => ({
      department: r.department,
      total: parseInt(r.total),
      compliant: parseInt(r.compliant),
      slaComplianceRate: r.total > 0
        ? Math.round((parseInt(r.compliant) / parseInt(r.total)) * 100 * 10) / 10
        : 0,
    }));

    const totalAll = byDepartment.reduce((s, d) => s + d.total, 0);
    const compliantAll = byDepartment.reduce((s, d) => s + d.compliant, 0);
    const overallRate = totalAll > 0 ? Math.round((compliantAll / totalAll) * 100 * 10) / 10 : 0;

    return res.json({
      success: true,
      data: { slaComplianceRate: overallRate, byDepartment },
    });
  } catch (err) {
    console.error('Error fetching SLA metrics:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch SLA metrics' });
  }
});

// GET /analytics/metrics/completion-rates
app.get('/analytics/metrics/completion-rates', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         service_code,
         COUNT(*) FILTER (WHERE event_type = 'form_submit_start') AS starts,
         COUNT(*) FILTER (WHERE event_type = 'form_submit_success') AS successes
       FROM analytics_events
       WHERE service_code IS NOT NULL
         AND event_type IN ('form_submit_start', 'form_submit_success')
       GROUP BY service_code
       ORDER BY service_code`
    );

    const rates = result.rows.map(r => ({
      serviceCode: r.service_code,
      starts: parseInt(r.starts),
      successes: parseInt(r.successes),
      rate: parseInt(r.starts) > 0
        ? Math.round((parseInt(r.successes) / parseInt(r.starts)) * 100 * 10) / 10
        : 0,
    }));

    return res.json({ success: true, data: { rates } });
  } catch (err) {
    console.error('Error fetching completion rates:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch completion rates' });
  }
});

// GET /analytics/metrics/revenue
app.get('/analytics/metrics/revenue', async (req, res) => {
  try {
    const { from, to } = req.query;
    const fromDate = from || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const toDate = to || new Date().toISOString().split('T')[0];

    const byDayResult = await pool.query(
      `SELECT DATE(created_at) AS day, SUM(transaction_fee) AS revenue
       FROM service_requests
       WHERE created_at BETWEEN $1 AND $2::date + INTERVAL '1 day'
       GROUP BY day ORDER BY day ASC`,
      [fromDate, toDate]
    );

    const byServiceResult = await pool.query(
      `SELECT service_code, SUM(transaction_fee) AS revenue
       FROM service_requests
       WHERE created_at BETWEEN $1 AND $2::date + INTERVAL '1 day'
       GROUP BY service_code ORDER BY revenue DESC`,
      [fromDate, toDate]
    );

    const byCategoryResult = await pool.query(
      `SELECT service_category, SUM(transaction_fee) AS revenue
       FROM service_requests
       WHERE created_at BETWEEN $1 AND $2::date + INTERVAL '1 day'
       GROUP BY service_category ORDER BY revenue DESC`,
      [fromDate, toDate]
    );

    const totalRevenue = byDayResult.rows.reduce((s, r) => s + parseFloat(r.revenue || 0), 0);

    return res.json({
      success: true,
      data: {
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        byDay: byDayResult.rows.map(r => ({ day: r.day, revenue: parseFloat(r.revenue || 0) })),
        byService: byServiceResult.rows.map(r => ({ serviceCode: r.service_code, revenue: parseFloat(r.revenue || 0) })),
        byCategory: byCategoryResult.rows.map(r => ({ category: r.service_category, revenue: parseFloat(r.revenue || 0) })),
      },
    });
  } catch (err) {
    console.error('Error fetching revenue metrics:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch revenue metrics' });
  }
});

// POST /analytics/reports/export
app.post('/analytics/reports/export', async (req, res) => {
  try {
    const { type, metrics, dateRange } = req.body;
    const from = dateRange?.from || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const to = dateRange?.to || new Date().toISOString().split('T')[0];

    // Gather summary data
    const [dauRow, txRow, slaRow] = await Promise.all([
      pool.query(
        `SELECT COUNT(DISTINCT user_id) AS dau FROM analytics_events WHERE DATE(created_at) = CURRENT_DATE`
      ),
      pool.query(
        `SELECT COUNT(*) AS total, COALESCE(SUM(transaction_fee), 0) AS revenue
         FROM service_requests WHERE created_at BETWEEN $1 AND $2::date + INTERVAL '1 day'`,
        [from, to]
      ),
      pool.query(
        `SELECT COUNT(*) AS total,
                COUNT(*) FILTER (WHERE resolved_at IS NOT NULL AND resolved_at - created_at <= INTERVAL '7 days') AS compliant
         FROM grievances WHERE created_at BETWEEN $1 AND $2::date + INTERVAL '1 day'`,
        [from, to]
      ),
    ]);

    const total = parseInt(slaRow.rows[0].total);
    const compliant = parseInt(slaRow.rows[0].compliant);

    const summary = {
      type: type || 'json',
      dateRange: { from, to },
      dau: parseInt(dauRow.rows[0].dau),
      totalTransactions: parseInt(txRow.rows[0].total),
      totalRevenue: parseFloat(txRow.rows[0].revenue),
      slaComplianceRate: total > 0 ? Math.round((compliant / total) * 100 * 10) / 10 : 0,
      generatedAt: new Date().toISOString(),
    };

    return res.json({ success: true, data: summary });
  } catch (err) {
    console.error('Error generating report:', err);
    return res.status(500).json({ success: false, error: 'Failed to generate report' });
  }
});

const PORT = process.env.PORT || 3007;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Analytics service running on port ${PORT}`);
  });
}

module.exports = { app, pool };
