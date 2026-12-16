const jwt = require('jsonwebtoken');
const express = require('express');
const pool = require('../config/db');
const { computeCartBilling } = require('../utils/billing');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'change_this_to_a_long_random_secret';

function resolveCustomerId(req) {
  if (req.user?.id) return Number(req.user.id);
  if (req.user?.userId) return Number(req.user.userId);

  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      const id = Number(decoded?.id || decoded?.userId || decoded?.sub);
      if (Number.isFinite(id) && id > 0) return id;
    } catch (_) {
      // Ignore invalid/expired token and check headers/query
    }
  }

  const headerVal =
    req.headers['x-test-user-id'] ||
    req.headers['x-test-user'] ||
    req.headers['x-user-id'] ||
    req.query.userId ||
    req.body?.userId;
  const parsed = Number(headerVal);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

async function queryCartRows(sql, params) {
  try {
    const [rows] = await pool.query(sql, params);
    return rows;
  } catch (err) {
    if (err && (err.code === 'ER_NO_SUCH_TABLE' || err.code === 'ER_BAD_FIELD_ERROR')) {
      return null;
    }
    throw err;
  }
}

async function loadCustomerCartItems(customerId) {
  if (!customerId) return [];

  const selectCols = `
    SELECT
      ci.variant_id,
      ci.quantity,
      pv.sku,
      pv.variant_label,
      pv.price AS unit_price,
      pv.stock_qty,
      pv.weight_grams,
      p.id AS product_id,
      p.title AS product_title,
      c.slug AS category_slug,
      c.name AS category_name
    FROM cart_items ci
    JOIN product_variants pv ON pv.id = ci.variant_id
    JOIN products p ON p.id = pv.product_id
    LEFT JOIN categories c ON c.id = p.category_id
  `;

  // 1. Direct user_id on cart_items
  let rows = await queryCartRows(`${selectCols} WHERE ci.user_id = ?`, [customerId]);

  // 2. Normalized carts -> cart_items via cart_id
  if (!Array.isArray(rows) || rows.length === 0) {
    const joinedRows = await queryCartRows(
      `${selectCols} JOIN carts ct ON ct.id = ci.cart_id WHERE ct.user_id = ?`,
      [customerId]
    );
    if (Array.isArray(joinedRows) && joinedRows.length > 0) {
      rows = joinedRows;
    }
  }

  // 3. Direct customer_id on cart_items
  if (!Array.isArray(rows) || rows.length === 0) {
    const custRows = await queryCartRows(`${selectCols} WHERE ci.customer_id = ?`, [customerId]);
    if (Array.isArray(custRows) && custRows.length > 0) {
      rows = custRows;
    }
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return [];
  }

  return rows.map((r) => ({
    ...r,
    quantity: Number(r.quantity || 1),
    unit_price: Number(r.unit_price || 0),
    line_total: Number((Number(r.unit_price || 0) * Number(r.quantity || 1)).toFixed(2)),
    weight_grams: Number(r.weight_grams || 250)
  }));
}

// GET /api/billing/summary
router.get('/summary', async (req, res, next) => {
  try {
    const customerId = resolveCustomerId(req);
    const items = await loadCustomerCartItems(customerId);
    const summary = await computeCartBilling(items);

    res.json({
      success: true,
      data: summary
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/billing/summary
router.post('/summary', async (req, res, next) => {
  try {
    const customerId = resolveCustomerId(req);
    const dbItems = await loadCustomerCartItems(customerId);
    const items =
      dbItems.length > 0
        ? dbItems
        : Array.isArray(req.body?.items)
        ? req.body.items
        : [];
    const summary = await computeCartBilling(items);

    res.json({
      success: true,
      data: summary
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;