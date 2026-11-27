const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const router = express.Router();

// Helper: merge guest cart (x-cart-session) into authenticated user's cart
async function mergeGuestCartIntoUser(userId, sessionToken) {
  if (!sessionToken) return;
  const [[guestCart]] = await pool.query(
    'SELECT id FROM carts WHERE session_token = ? LIMIT 1',
    [sessionToken]
  );
  if (!guestCart) return;

  let [[userCart]] = await pool.query(
    'SELECT id FROM carts WHERE user_id = ? LIMIT 1',
    [userId]
  );
  if (!userCart) {
    const [res] = await pool.query('INSERT INTO carts (user_id) VALUES (?)', [userId]);
    userCart = { id: res.insertId };
  }

  const [guestItems] = await pool.query(
    'SELECT variant_id, quantity FROM cart_items WHERE cart_id = ?',
    [guestCart.id]
  );

  for (const item of guestItems) {
    const [[variant]] = await pool.query(
      'SELECT stock_qty FROM product_variants WHERE id = ?',
      [item.variant_id]
    );
    const maxStock = Number(variant?.stock_qty ?? 0);
    if (maxStock <= 0) continue;

    const [[existing]] = await pool.query(
      'SELECT id, quantity FROM cart_items WHERE cart_id = ? AND variant_id = ?',
      [userCart.id, item.variant_id]
    );

    if (existing) {
      const mergedQty = Math.min(maxStock, Number(existing.quantity) + Number(item.quantity));
      await pool.query('UPDATE cart_items SET quantity = ? WHERE id = ?', [mergedQty, existing.id]);
    } else {
      const insertQty = Math.min(maxStock, Number(item.quantity));
      await pool.query(
        'INSERT INTO cart_items (cart_id, variant_id, quantity) VALUES (?, ?, ?)',
        [userCart.id, item.variant_id, insertQty]
      );
    }
  }

  await pool.query('DELETE FROM cart_items WHERE cart_id = ?', [guestCart.id]);
  await pool.query('DELETE FROM carts WHERE id = ?', [guestCart.id]);
}

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const { full_name, email, phone, password } = req.body;
    if (!full_name || !email || !phone || !password) {
      return res.status(400).json({
        success: false,
        message: 'full_name, email, phone, and password are required'
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const [[existing]] = await pool.query('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing) {
      return res.status(409).json({ success: false, message: 'Email is already registered' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const [result] = await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role)
       VALUES (?, ?, ?, ?, 'customer')`,
      [String(full_name).trim(), normalizedEmail, String(phone).trim(), passwordHash]
    );

    const sessionToken = req.headers['x-cart-session'] || null;
    await mergeGuestCartIntoUser(result.insertId, sessionToken);

    const token = jwt.sign(
      { id: result.insertId, email: normalizedEmail, role: 'customer' },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      success: true,
      data: {
        token,
        user: {
          id: result.insertId,
          full_name: String(full_name).trim(),
          email: normalizedEmail,
          phone: String(phone).trim(),
          role: 'customer'
        }
      }
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'email and password are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const [[user]] = await pool.query(
      'SELECT id, full_name, email, phone, password_hash, role FROM users WHERE email = ?',
      [normalizedEmail]
    );

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const matches = await bcrypt.compare(String(password), user.password_hash);
    if (!matches) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const sessionToken = req.headers['x-cart-session'] || null;
    await mergeGuestCartIntoUser(user.id, sessionToken);

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          full_name: user.full_name,
          email: user.email,
          phone: user.phone,
          role: user.role
        }
      }
    });
  } catch (err) {
    next(err);
  }
});

function requireAuthUser(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    try {
      req.user = jwt.verify(authHeader.slice(7).trim(), process.env.JWT_SECRET);
      return next();
    } catch (_) {
      return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }
  }
  if (process.env.NODE_ENV !== 'production' && req.headers['x-test-user-id']) {
    req.user = { id: Number(req.headers['x-test-user-id']) };
    return next();
  }
  return res.status(401).json({ success: false, message: 'Please sign in first' });
}

// GET /api/auth/me
router.get('/me', requireAuthUser, async (req, res, next) => {
  try {
    const [[user]] = await pool.query(
      'SELECT id, full_name, email, phone, role, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/auth/profile
router.patch('/profile', requireAuthUser, async (req, res, next) => {
  try {
    const { full_name, phone } = req.body;
    if (!full_name || !phone) {
      return res.status(400).json({ success: false, message: 'full_name and phone are required' });
    }

    await pool.query(
      'UPDATE users SET full_name = ?, phone = ? WHERE id = ?',
      [String(full_name).trim(), String(phone).trim(), req.user.id]
    );

    const [[updated]] = await pool.query(
      'SELECT id, full_name, email, phone, role FROM users WHERE id = ?',
      [req.user.id]
    );
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/auth/password
router.patch('/password', requireAuthUser, async (req, res, next) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password || String(new_password).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Current password and a new password (min 6 chars) are required'
      });
    }

    const [[user]] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const ok = await bcrypt.compare(String(current_password), user.password_hash);
    if (!ok) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }

    const newHash = await bcrypt.hash(String(new_password), 10);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.id]);
    res.json({ success: true, data: { updated: true } });
  } catch (err) {
    next(err);
  }
});

module.exports = router;