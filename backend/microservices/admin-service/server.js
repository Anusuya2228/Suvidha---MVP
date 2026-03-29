require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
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

const JWT_SECRET = process.env.JWT_SECRET || 'suvidha_jwt_secret_dev';

const DEPARTMENTS = [
  'Electricity', 'Water Supply', 'Roads & Infrastructure', 'Sanitation',
  'Parks & Recreation', 'Building & Planning', 'Transport', 'Social Welfare',
  'Revenue', 'General',
];

// ─── RBAC Middleware ───────────────────────────────────────────────────────────

function requireAuth(roles = []) {
  return (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: 'Authorization header required' });
    }

    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = decoded;

      if (roles.length > 0 && !roles.includes(decoded.role)) {
        return res.status(403).json({ success: false, error: 'Insufficient permissions' });
      }

      next();
    } catch (err) {
      return res.status(401).json({ success: false, error: 'Invalid or expired token' });
    }
  };
}

// Department-scoped filter: department-admin sees only their dept, super-admin sees all
function departmentFilter(req) {
  if (req.user.role === 'super-admin') return null;
  if (req.user.role === 'department-admin') return req.user.department || null;
  return null;
}

// ─── Audit Log Helper ─────────────────────────────────────────────────────────

async function writeAuditLog(client, { actorId, actorRole, actionType, targetType, targetId, oldValue, newValue }) {
  await client.query(
    `INSERT INTO audit_logs (actor_id, actor_role, action_type, target_type, target_id, old_value, new_value)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      actorId,
      actorRole,
      actionType,
      targetType,
      targetId,
      oldValue ? JSON.stringify(oldValue) : null,
      newValue ? JSON.stringify(newValue) : null,
    ]
  );
}

// ─── GET /admin/grievances ────────────────────────────────────────────────────

app.get('/admin/grievances',
  requireAuth(['super-admin', 'department-admin', 'staff']),
  async (req, res) => {
    try {
      const { status, department, from, to, sla_breach, page = 1, limit = 20 } = req.query;
      const offset = (parseInt(page) - 1) * parseInt(limit);
      const deptScope = departmentFilter(req);

      const conditions = [];
      const params = [];
      let idx = 1;

      if (status) { conditions.push(`g.status = $${idx++}`); params.push(status); }

      const effectiveDept = deptScope || department;
      if (effectiveDept) { conditions.push(`g.department = $${idx++}`); params.push(effectiveDept); }

      if (from) { conditions.push(`g.created_at >= $${idx++}`); params.push(from); }
      if (to) { conditions.push(`g.created_at <= $${idx++}::date + INTERVAL '1 day'`); params.push(to); }

      if (sla_breach === 'true') {
        conditions.push(`g.sla_deadline < NOW() AND g.status != 'resolved'`);
      }

      // staff can only see grievances assigned to them
      if (req.user.role === 'staff') {
        conditions.push(`g.assigned_to = $${idx++}`);
        params.push(req.user.userId);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      const countResult = await pool.query(
        `SELECT COUNT(*) AS total FROM grievances g ${where}`,
        params
      );

      const dataResult = await pool.query(
        `SELECT g.*, u.mobile AS user_mobile
         FROM grievances g
         LEFT JOIN users u ON g.user_id = u.id
         ${where}
         ORDER BY g.created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, parseInt(limit), offset]
      );

      return res.json({
        success: true,
        data: {
          grievances: dataResult.rows,
          total: parseInt(countResult.rows[0].total),
          page: parseInt(page),
        },
      });
    } catch (err) {
      console.error('Error fetching grievances:', err);
      return res.status(500).json({ success: false, error: 'Failed to fetch grievances' });
    }
  }
);

// ─── PATCH /admin/grievances/:id ──────────────────────────────────────────────

app.patch('/admin/grievances/:id',
  requireAuth(['super-admin', 'department-admin', 'staff']),
  async (req, res) => {
    try {
      const { id } = req.params;
      const { status, comment, assignedTo } = req.body;
      const actor = req.user;

      const existing = await pool.query(`SELECT * FROM grievances WHERE id = $1`, [id]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'Grievance not found' });
      }

      const grievance = existing.rows[0];

      // staff can only update grievances assigned to them
      if (actor.role === 'staff' && grievance.assigned_to !== actor.userId) {
        return res.status(403).json({ success: false, error: 'You can only update grievances assigned to you' });
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        const updates = [];
        const updateParams = [];
        let pIdx = 1;

        if (status) { updates.push(`status = $${pIdx++}`); updateParams.push(status); }
        if (assignedTo) { updates.push(`assigned_to = $${pIdx++}`); updateParams.push(assignedTo); }
        if (status === 'resolved') { updates.push(`resolved_at = NOW()`); }
        updates.push(`updated_at = NOW()`);

        let updatedGrievance = grievance;
        if (updates.length > 1) {
          updateParams.push(id);
          const updateResult = await client.query(
            `UPDATE grievances SET ${updates.join(', ')} WHERE id = $${pIdx} RETURNING *`,
            updateParams
          );
          updatedGrievance = updateResult.rows[0];
        }

        if (comment) {
          await client.query(
            `INSERT INTO grievance_comments (grievance_id, comment) VALUES ($1, $2)`,
            [id, comment]
          );
        }

        // Write audit log entries for each change
        if (status && status !== grievance.status) {
          await writeAuditLog(client, {
            actorId: actor.userId,
            actorRole: actor.role,
            actionType: 'status_update',
            targetType: 'grievance',
            targetId: id,
            oldValue: { status: grievance.status },
            newValue: { status },
          });
        }

        if (assignedTo && assignedTo !== grievance.assigned_to) {
          await writeAuditLog(client, {
            actorId: actor.userId,
            actorRole: actor.role,
            actionType: 'reassign',
            targetType: 'grievance',
            targetId: id,
            oldValue: { assignedTo: grievance.assigned_to },
            newValue: { assignedTo },
          });
        }

        if (comment) {
          await writeAuditLog(client, {
            actorId: actor.userId,
            actorRole: actor.role,
            actionType: 'comment_add',
            targetType: 'grievance',
            targetId: id,
            oldValue: null,
            newValue: { comment },
          });
        }

        await client.query('COMMIT');
        return res.json({ success: true, data: { grievance: updatedGrievance } });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      console.error('Error updating grievance:', err);
      return res.status(500).json({ success: false, error: 'Failed to update grievance' });
    }
  }
);

// ─── GET /admin/audit-log ─────────────────────────────────────────────────────

app.get('/admin/audit-log',
  requireAuth(['super-admin']),
  async (req, res) => {
    try {
      const { from, to, actorId, page = 1, limit = 50 } = req.query;
      const offset = (parseInt(page) - 1) * parseInt(limit);

      const conditions = [];
      const params = [];
      let idx = 1;

      if (from) { conditions.push(`al.created_at >= $${idx++}`); params.push(from); }
      if (to) { conditions.push(`al.created_at <= $${idx++}::date + INTERVAL '1 day'`); params.push(to); }
      if (actorId) { conditions.push(`al.actor_id = $${idx++}`); params.push(actorId); }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      const countResult = await pool.query(
        `SELECT COUNT(*) AS total FROM audit_logs al ${where}`,
        params
      );

      const dataResult = await pool.query(
        `SELECT al.*, u.mobile AS actor_mobile
         FROM audit_logs al
         LEFT JOIN users u ON al.actor_id = u.id
         ${where}
         ORDER BY al.created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, parseInt(limit), offset]
      );

      return res.json({
        success: true,
        data: {
          entries: dataResult.rows,
          total: parseInt(countResult.rows[0].total),
        },
      });
    } catch (err) {
      console.error('Error fetching audit log:', err);
      return res.status(500).json({ success: false, error: 'Failed to fetch audit log' });
    }
  }
);

// ─── GET /admin/staff ─────────────────────────────────────────────────────────

app.get('/admin/staff',
  requireAuth(['super-admin', 'department-admin']),
  async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT id, mobile, role, department, kyc_status, created_at
         FROM users
         WHERE role != 'citizen'
         ORDER BY role, department, created_at DESC`
      );

      return res.json({ success: true, data: { staff: result.rows } });
    } catch (err) {
      console.error('Error fetching staff:', err);
      return res.status(500).json({ success: false, error: 'Failed to fetch staff' });
    }
  }
);

// ─── POST /admin/staff ────────────────────────────────────────────────────────

app.post('/admin/staff',
  requireAuth(['super-admin']),
  async (req, res) => {
    try {
      const { userId, role, department } = req.body;
      if (!userId || !role) {
        return res.status(400).json({ success: false, error: 'userId and role are required' });
      }

      const result = await pool.query(
        `UPDATE users SET role = $1, department = $2 WHERE id = $3 RETURNING id, mobile, role, department`,
        [role, department || null, userId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }

      return res.status(201).json({ success: true, data: { staff: result.rows[0] } });
    } catch (err) {
      console.error('Error creating/updating staff:', err);
      return res.status(500).json({ success: false, error: 'Failed to update staff' });
    }
  }
);

// ─── PATCH /admin/staff/:userId/role ─────────────────────────────────────────

app.patch('/admin/staff/:userId/role',
  requireAuth(['super-admin']),
  async (req, res) => {
    try {
      const { userId } = req.params;
      const { role } = req.body;
      const actor = req.user;

      if (!role) {
        return res.status(400).json({ success: false, error: 'role is required' });
      }

      const existing = await pool.query(`SELECT * FROM users WHERE id = $1`, [userId]);
      if (existing.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }

      const oldRole = existing.rows[0].role;

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        const result = await client.query(
          `UPDATE users SET role = $1 WHERE id = $2 RETURNING id, mobile, role, department`,
          [role, userId]
        );

        await writeAuditLog(client, {
          actorId: actor.userId,
          actorRole: actor.role,
          actionType: 'role_change',
          targetType: 'user',
          targetId: userId,
          oldValue: { role: oldRole },
          newValue: { role },
        });

        await client.query('COMMIT');
        return res.json({ success: true, data: { staff: result.rows[0] } });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      console.error('Error updating staff role:', err);
      return res.status(500).json({ success: false, error: 'Failed to update staff role' });
    }
  }
);

// ─── GET /admin/departments ───────────────────────────────────────────────────

app.get('/admin/departments',
  requireAuth(['super-admin', 'department-admin', 'staff']),
  (req, res) => {
    return res.json({ success: true, data: { departments: DEPARTMENTS } });
  }
);

const PORT = process.env.PORT || 3008;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Admin service running on port ${PORT}`);
  });
}

module.exports = { app, pool };
