require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const webpush = require('web-push');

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

// Configure VAPID keys if available
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY;
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:admin@suvidha.gov.in';

let webPushConfigured = false;
if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  webPushConfigured = true;
  console.log('Web Push configured with VAPID keys');
} else {
  console.warn('VAPID keys not set — push notifications will be simulated');
}

// POST /notifications/subscribe
app.post('/notifications/subscribe', async (req, res) => {
  try {
    const { userId, subscription } = req.body;
    if (!userId || !subscription || !subscription.endpoint) {
      return res.status(400).json({ success: false, error: 'userId and subscription with endpoint are required' });
    }

    const { endpoint, keys } = subscription;
    const p256dh = keys?.p256dh || '';
    const auth = keys?.auth || '';

    await pool.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh_key, auth_key)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (endpoint) DO NOTHING`,
      [userId, endpoint, p256dh, auth]
    );

    return res.status(201).json({ success: true, data: { message: 'Subscription saved' } });
  } catch (err) {
    console.error('Error saving subscription:', err);
    return res.status(500).json({ success: false, error: 'Failed to save subscription' });
  }
});

// DELETE /notifications/subscribe/:userId
app.delete('/notifications/subscribe/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    await pool.query(
      `DELETE FROM push_subscriptions WHERE user_id = $1`,
      [userId]
    );

    return res.json({ success: true, data: { message: 'Subscriptions removed' } });
  } catch (err) {
    console.error('Error removing subscriptions:', err);
    return res.status(500).json({ success: false, error: 'Failed to remove subscriptions' });
  }
});

// POST /notifications/send
app.post('/notifications/send', async (req, res) => {
  try {
    const { userId, title, body, url, referenceNumber } = req.body;
    if (!userId || !title || !body) {
      return res.status(400).json({ success: false, error: 'userId, title, and body are required' });
    }

    const result = await pool.query(
      `SELECT * FROM push_subscriptions WHERE user_id = $1`,
      [userId]
    );

    const subscriptions = result.rows;
    let sent = 0;
    let failed = 0;

    const payload = JSON.stringify({ title, body, url, referenceNumber });

    for (const sub of subscriptions) {
      const pushSubscription = {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh_key, auth: sub.auth_key },
      };

      try {
        if (webPushConfigured) {
          await webpush.sendNotification(pushSubscription, payload);
        } else {
          console.log(`[SIMULATED PUSH] to ${sub.endpoint.substring(0, 50)}...`);
        }
        sent++;
      } catch (pushErr) {
        if (pushErr.statusCode === 410) {
          // Stale subscription — remove it
          await pool.query(`DELETE FROM push_subscriptions WHERE endpoint = $1`, [sub.endpoint]);
          console.log(`Removed stale subscription: ${sub.endpoint.substring(0, 50)}...`);
        } else {
          console.error('Push delivery error:', pushErr.message);
        }
        failed++;
      }
    }

    return res.json({ success: true, data: { sent, failed } });
  } catch (err) {
    console.error('Error sending notifications:', err);
    return res.status(500).json({ success: false, error: 'Failed to send notifications' });
  }
});

// GET /notifications/subscriptions/:userId
app.get('/notifications/subscriptions/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const result = await pool.query(
      `SELECT id, endpoint, created_at FROM push_subscriptions WHERE user_id = $1`,
      [userId]
    );

    return res.json({ success: true, data: { subscriptions: result.rows } });
  } catch (err) {
    console.error('Error fetching subscriptions:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch subscriptions' });
  }
});

const PORT = process.env.PORT || 3006;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Notification service running on port ${PORT}`);
  });
}

module.exports = { app, pool };
