const jwt = require('jsonwebtoken');
const pool = require('../config/db');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'subhcollection_dev_secret_change_me';
}

function parseJsonSafe(val, fallback = null) {
  if (!val) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

async function attachAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = bearerToken || req.headers['x-auth-token'];

  if (token) {
    try {
      const decoded = jwt.verify(token, getJwtSecret());
      const userId = decoded.id || decoded.sub;
      const [rows] = await pool.query(
        `SELECT id, name, email, mobile, role, address, addresses_json, cart_data, is_verified, photourl, created_at
         FROM users WHERE id = ? LIMIT 1`,
        [userId]
      );
      if (rows.length > 0) {
        req.user = {
          ...rows[0],
          addressObj: parseJsonSafe(rows[0].address, {}),
          addresses: parseJsonSafe(rows[0].addresses_json, [])
        };
        return next();
      }
    } catch {
      // Invalid or expired token
    }
  }

  next();
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  if (String(req.user.role || '').toLowerCase() !== 'admin') {
    return res.status(403).json({ success: false, message: 'Admin access required.' });
  }
  next();
}

module.exports = {
  getJwtSecret,
  parseJsonSafe,
  attachAuth,
  requireAuth,
  requireAdmin
};