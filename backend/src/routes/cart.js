const express = require('express');
const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const router = express.Router();

// Optional auth helper: attaches req.user if valid Bearer token is provided
function attachOptionalUser(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    try {
      req.user = jwt.verify(token, process.env.JWT_SECRET);
    } catch (_) {
      req.user = null;
    }
  }
  next();
}

router.use(attachOptionalUser);

async function getOrCreateCartId(req, res) {
  const userId = req.user?.id || null;
  let sessionToken = req.headers['x-cart-session'] || null;

  if (userId) {
    const [[existingUserCart]] = await pool.query(
      'SELECT id FROM carts WHERE user_id = ? LIMIT 1',
      [userId]
    );
    if (existingUserCart) {
      return { cartId: existingUserCart.id, sessionToken };
    }

    // Claim guest cart if sessionToken was sent
    if (sessionToken) {
      const [[guestCart]] = await pool.query(
        'SELECT id FROM carts WHERE session_token = ? LIMIT 1',
        [sessionToken]
      );
      if (guestCart) {
        await pool.query('UPDATE carts SET user_id = ? WHERE id = ?', [userId, guestCart.id]);
        return { cartId: guestCart.id, sessionToken };
      }
    }

    const [insertRes] = await pool.query('INSERT INTO carts (user_id) VALUES (?)', [userId]);
    return { cartId: insertRes.insertId, sessionToken };
  }

  if (!sessionToken) {
    sessionToken = uuidv4();
  }
  res.setHeader('x-cart-session', sessionToken);

  const [[existingGuestCart]] = await pool.query(
    'SELECT id FROM carts WHERE session_token = ? LIMIT 1',
    [sessionToken]
  );
  if (existingGuestCart) {
    return { cartId: existingGuestCart.id, sessionToken };
  }

  const [insertRes] = await pool.query(
    'INSERT INTO carts (session_token) VALUES (?)',
    [sessionToken]
  );
  return { cartId: insertRes.insertId, sessionToken };
}

async function buildCartPayload(cartId, sessionToken) {
  const [items] = await pool.query(
    `SELECT
       ci.id AS cart_item_id,
       ci.variant_id,
       ci.quantity,
       pv.sku,
       pv.variant_label,
       pv.color,
       pv.price AS unit_price,
       pv.stock_qty,
       pv.weight_grams,
       p.id AS product_id,
       p.title AS product_title,
       p.slug AS product_slug,
       p.is_fragile,
       (pv.price * ci.quantity) AS line_total,
       (
         SELECT pi.image_url
         FROM product_images pi
         WHERE pi.product_id = p.id
         ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
         LIMIT 1
       ) AS image_url
     FROM cart_items ci
     JOIN product_variants pv ON pv.id = ci.variant_id
     JOIN products p ON p.id = pv.product_id
     WHERE ci.cart_id = ? AND pv.is_active = 1 AND p.is_active = 1
     ORDER BY ci.id ASC`,
    [cartId]
  );

  const subtotal = items.reduce((sum, item) => sum + Number(item.line_total), 0);
  const totalQty = items.reduce((sum, item) => sum + Number(item.quantity), 0);

  return {
    cartId,
    sessionToken,
    items,
    totalQty,
    subtotal: Number(subtotal.toFixed(2))
  };
}

// GET /api/cart
router.get('/', async (req, res, next) => {
  try {
    const { cartId, sessionToken } = await getOrCreateCartId(req, res);
    const payload = await buildCartPayload(cartId, sessionToken);
    res.json({ success: true, data: payload });
  } catch (err) {
    next(err);
  }
});

// POST /api/cart/items  -> { variant_id, quantity }
router.post('/items', async (req, res, next) => {
  try {
    const variantId = Number(req.body.variant_id);
    const quantity = Number(req.body.quantity ?? 1);

    if (!Number.isInteger(variantId) || variantId <= 0) {
      return res.status(400).json({ success: false, message: 'Valid variant_id is required' });
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ success: false, message: 'Quantity must be at least 1' });
    }

    const [[variant]] = await pool.query(
      `SELECT pv.id, pv.stock_qty, pv.is_active, p.is_active AS product_active
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       WHERE pv.id = ?`,
      [variantId]
    );

    if (!variant || !variant.is_active || !variant.product_active) {
      return res.status(404).json({ success: false, message: 'Product variant unavailable' });
    }

    const { cartId, sessionToken } = await getOrCreateCartId(req, res);

    const [[existingItem]] = await pool.query(
      'SELECT id, quantity FROM cart_items WHERE cart_id = ? AND variant_id = ?',
      [cartId, variantId]
    );

    const nextQty = (existingItem ? Number(existingItem.quantity) : 0) + quantity;
    if (nextQty > Number(variant.stock_qty)) {
      return res.status(400).json({
        success: false,
        message: `Only ${variant.stock_qty} unit(s) available in stock`
      });
    }

    if (existingItem) {
      await pool.query('UPDATE cart_items SET quantity = ? WHERE id = ?', [nextQty, existingItem.id]);
    } else {
      await pool.query(
        'INSERT INTO cart_items (cart_id, variant_id, quantity) VALUES (?, ?, ?)',
        [cartId, variantId, nextQty]
      );
    }

    const payload = await buildCartPayload(cartId, sessionToken);
    res.status(201).json({ success: true, data: payload });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/cart/items/:variantId  -> { quantity } (0 removes item)
router.patch('/items/:variantId', async (req, res, next) => {
  try {
    const variantId = Number(req.params.variantId);
    const quantity = Number(req.body.quantity);

    if (!Number.isInteger(variantId) || variantId <= 0) {
      return res.status(400).json({ success: false, message: 'Valid variantId is required' });
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      return res.status(400).json({ success: false, message: 'Quantity cannot be negative' });
    }

    const { cartId, sessionToken } = await getOrCreateCartId(req, res);

    if (quantity === 0) {
      await pool.query('DELETE FROM cart_items WHERE cart_id = ? AND variant_id = ?', [
        cartId,
        variantId
      ]);
      const payload = await buildCartPayload(cartId, sessionToken);
      return res.json({ success: true, data: payload });
    }

    const [[variant]] = await pool.query(
      'SELECT stock_qty, is_active FROM product_variants WHERE id = ?',
      [variantId]
    );
    if (!variant || !variant.is_active) {
      return res.status(404).json({ success: false, message: 'Variant not found' });
    }
    if (quantity > Number(variant.stock_qty)) {
      return res.status(400).json({
        success: false,
        message: `Only ${variant.stock_qty} unit(s) available in stock`
      });
    }

    await pool.query(
      'UPDATE cart_items SET quantity = ? WHERE cart_id = ? AND variant_id = ?',
      [quantity, cartId, variantId]
    );

    const payload = await buildCartPayload(cartId, sessionToken);
    res.json({ success: true, data: payload });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/cart/items/:variantId
router.delete('/items/:variantId', async (req, res, next) => {
  try {
    const variantId = Number(req.params.variantId);
    const { cartId, sessionToken } = await getOrCreateCartId(req, res);

    await pool.query('DELETE FROM cart_items WHERE cart_id = ? AND variant_id = ?', [
      cartId,
      variantId
    ]);

    const payload = await buildCartPayload(cartId, sessionToken);
    res.json({ success: true, data: payload });
  } catch (err) {
    next(err);
  }
});

module.exports = router;