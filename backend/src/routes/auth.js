const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { getJwtSecret, parseJsonSafe, requireAuth } = require('../middleware/auth');

const router = express.Router();

const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '30d' }
  );
}

function formatUserResponse(row) {
  return {
    id: row.id,
    name: row.name,
    full_name: row.name,
    email: row.email,
    mobile: row.mobile,
    phone: row.mobile,
    role: row.role,
    address: parseJsonSafe(row.address, {}),
    addresses: parseJsonSafe(row.addresses_json, []),
    cart_data: row.cart_data || '[]',
    is_verified: Number(row.is_verified || 0),
    photourl: row.photourl || null,
    created_at: row.created_at
  };
}

router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body.name || req.body.full_name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const mobile = String(req.body.mobile || req.body.phone || '').trim();
    const password = String(req.body.password || '');

    if (!name || !email || !mobile || !password) {
      return res
        .status(400)
        .json({ success: false, message: 'Name, email, mobile, and password are required.' });
    }

    if (!STRONG_PASSWORD_REGEX.test(password)) {
      return res.status(400).json({
        success: false,
        message:
          'Password must be at least 8 characters with 1 uppercase, 1 lowercase, 1 number, and 1 special character.'
      });
    }

    const [existing] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existing.length > 0) {
      return res
        .status(409)
        .json({ success: false, message: 'An account with this email already exists.' });
    }

    const defaultAddr =
      req.body.address && typeof req.body.address === 'object'
        ? JSON.stringify(req.body.address)
        : JSON.stringify({
            line1: '',
            city: '',
            state: 'Uttar Pradesh',
            pincode: '',
            country: 'India'
          });

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO users (name, email, password, mobile, role, address, addresses_json, cart_data, is_verified)
       VALUES (?, ?, ?, ?, 'Customer', ?, '[]', '[]', 1)`,
      [name, email, passwordHash, mobile, defaultAddr]
    );

    const token = signToken({ id: result.insertId, email, role: 'Customer' });
    await pool.query('UPDATE users SET token = ? WHERE id = ?', [token, result.insertId]);

    const [rows] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [result.insertId]);
    res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      data: {
        token,
        user: formatUserResponse(rows[0])
      }
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const [rows] = await pool.query('SELECT * FROM users WHERE email = ? LIMIT 1', [email]);
    if (rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const dbUser = rows[0];
    const valid = await bcrypt.compare(password, dbUser.password);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const token = signToken(dbUser);
    await pool.query('UPDATE users SET token = ? WHERE id = ?', [token, dbUser.id]);

    res.json({
      success: true,
      message: 'Signed in successfully.',
      data: {
        token,
        user: formatUserResponse(dbUser)
      }
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [req.user.id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    res.json({ success: true, data: formatUserResponse(rows[0]) });
  } catch (err) {
    next(err);
  }
});

router.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const name = String(req.body.name ?? req.body.full_name ?? req.user.name).trim();
    const mobile = String(req.body.mobile ?? req.body.phone ?? req.user.mobile).trim();

    if (!name || !mobile) {
      return res.status(400).json({ success: false, message: 'Name and mobile are required.' });
    }

    await pool.query('UPDATE users SET name = ?, mobile = ? WHERE id = ?', [
      name,
      mobile,
      req.user.id
    ]);

    const [rows] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [req.user.id]);
    res.json({
      success: true,
      message: 'Profile updated.',
      data: formatUserResponse(rows[0])
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/password', requireAuth, async (req, res, next) => {
  try {
    const currentPassword = String(req.body.current_password || '');
    const newPassword = String(req.body.new_password || '');

    if (!currentPassword || !newPassword) {
      return res
        .status(400)
        .json({ success: false, message: 'Current password and new password are required.' });
    }

    if (!STRONG_PASSWORD_REGEX.test(newPassword)) {
      return res.status(400).json({
        success: false,
        message:
          'New password must be at least 8 characters with 1 uppercase, 1 lowercase, 1 number, and 1 special character.'
      });
    }

    const [rows] = await pool.query('SELECT password FROM users WHERE id = ? LIMIT 1', [
      req.user.id
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const match = await bcrypt.compare(currentPassword, rows[0].password);
    if (!match) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    }

    const nextHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password = ? WHERE id = ?', [nextHash, req.user.id]);

    res.json({ success: true, message: 'Password updated successfully.', data: { updated: true } });
  } catch (err) {
    next(err);
  }
});

module.exports = router;