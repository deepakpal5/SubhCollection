const express = require('express');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { generatePayuRequestHash } = require('../utils/payuHash');

const router = express.Router();

// Require logged-in customer (for a quick smoke test before building auth UI,
// you can pass a signed JWT or set TEST_USER_ID in .env during local API tests)
function requireAuth(req, res, next) {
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
  return res.status(401).json({ success: false, message: 'Authentication required for checkout' });
}

function computeShipping(subtotal, totalWeightGrams) {
  if (subtotal === 0) return 0;
  if (subtotal >= 999) return 0; // Free shipping above ₹999
  const slabs = Math.max(1, Math.ceil(totalWeightGrams / 500));
  return slabs * 60;
}

// POST /api/checkout
// Body: { cart_id?, shipping_name, shipping_phone, shipping_address, customer_email? }
router.post('/', requireAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const userId = req.user.id;
    const {
      shipping_name,
      shipping_phone,
      shipping_address,
      customer_email
    } = req.body;

    if (!shipping_name || !shipping_phone || !shipping_address) {
      conn.release();
      return res.status(400).json({
        success: false,
        message: 'shipping_name, shipping_phone, and shipping_address are required'
      });
    }

    await conn.beginTransaction();

    const [[user]] = await conn.query(
      'SELECT id, full_name, email, phone FROM users WHERE id = ?',
      [userId]
    );
    if (!user) {
      await conn.rollback();
      conn.release();
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const [[cart]] = await conn.query(
      'SELECT id FROM carts WHERE user_id = ? LIMIT 1',
      [userId]
    );
    if (!cart) {
      await conn.rollback();
      conn.release();
      return res.status(400).json({ success: false, message: 'Your cart is empty' });
    }

    const [cartItems] = await conn.query(
      `SELECT ci.variant_id, ci.quantity
       FROM cart_items ci
       WHERE ci.cart_id = ?
       ORDER BY ci.id ASC`,
      [cart.id]
    );

    if (cartItems.length === 0) {
      await conn.rollback();
      conn.release();
      return res.status(400).json({ success: false, message: 'Your cart has no items' });
    }

    let subtotal = 0;
    let totalWeight = 0;
    const lockedItems = [];

    for (const ci of cartItems) {
      const [[variant]] = await conn.query(
        `SELECT
           pv.id,
           pv.product_id,
           pv.variant_label,
           pv.price,
           pv.stock_qty,
           pv.weight_grams,
           pv.is_active,
           p.title AS product_title,
           p.is_active AS product_active
         FROM product_variants pv
         JOIN products p ON p.id = pv.product_id
         WHERE pv.id = ?
         FOR UPDATE`,
        [ci.variant_id]
      );

      if (!variant || !variant.is_active || !variant.product_active) {
        await conn.rollback();
        conn.release();
        return res.status(400).json({
          success: false,
          message: `Variant #${ci.variant_id} is no longer available`
        });
      }

      if (Number(variant.stock_qty) < Number(ci.quantity)) {
        await conn.rollback();
        conn.release();
        return res.status(409).json({
          success: false,
          message: `Insufficient stock for "${variant.product_title}" (${variant.variant_label}). Available: ${variant.stock_qty}`
        });
      }

      const unitPrice = Number(variant.price);
      const qty = Number(ci.quantity);
      const lineTotal = Number((unitPrice * qty).toFixed(2));

      subtotal += lineTotal;
      totalWeight += Number(variant.weight_grams || 250) * qty;

      lockedItems.push({
        variant_id: variant.id,
        product_title: variant.product_title,
        variant_label: variant.variant_label,
        unit_price: unitPrice,
        quantity: qty,
        line_total: lineTotal
      });

      await conn.query(
        'UPDATE product_variants SET stock_qty = stock_qty - ? WHERE id = ?',
        [qty, variant.id]
      );
    }

    subtotal = Number(subtotal.toFixed(2));
    const shippingAmount = Number(computeShipping(subtotal, totalWeight).toFixed(2));
    const totalAmount = Number((subtotal + shippingAmount).toFixed(2));

    const randSuffix = Math.floor(1000 + Math.random() * 9000);
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const orderNumber = `SUBH-${dateStamp}-${randSuffix}`;

    const [orderRes] = await conn.query(
      `INSERT INTO orders
         (order_number, user_id, shipping_name, shipping_phone, shipping_address,
          subtotal_amount, shipping_amount, total_amount, order_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_payment')`,
      [
        orderNumber,
        userId,
        shipping_name.trim(),
        shipping_phone.trim(),
        shipping_address.trim(),
        subtotal,
        shippingAmount,
        totalAmount
      ]
    );

    const orderId = orderRes.insertId;

    for (const item of lockedItems) {
      await conn.query(
        `INSERT INTO order_items
           (order_id, variant_id, product_title, variant_label, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          item.variant_id,
          item.product_title,
          item.variant_label,
          item.unit_price,
          item.quantity,
          item.line_total
        ]
      );
    }

    // PayU txnid <= 25 chars recommended
    const txnid = `TXN${orderId}${Date.now().toString().slice(-8)}`;
    const amountFormatted = totalAmount.toFixed(2);
    const productinfo = `SubhCollection Order ${orderNumber}`;
    const firstname = (shipping_name || user.full_name || 'Customer').trim().split(/\s+/)[0];
    const email = (customer_email || user.email || 'orders@subhcollection.com').trim();
    const phone = shipping_phone.trim();

    await conn.query(
      `INSERT INTO payments (order_id, gateway, txnid, amount, status)
       VALUES (?, 'payu', ?, ?, 'initiated')`,
      [orderId, txnid, totalAmount]
    );

    // Clear user's cart items once order is locked
    await conn.query('DELETE FROM cart_items WHERE cart_id = ?', [cart.id]);

    await conn.commit();
    conn.release();

    const key = process.env.PAYU_MERCHANT_KEY;
    const salt = process.env.PAYU_MERCHANT_SALT;
    const payuBaseUrl = process.env.PAYU_BASE_URL || 'https://test.payu.in';
    const surl = `${process.env.BACKEND_URL}/api/payu/callback`;
    const furl = `${process.env.BACKEND_URL}/api/payu/callback`;

    const hash = generatePayuRequestHash({
      key,
      txnid,
      amount: amountFormatted,
      productinfo,
      firstname,
      email,
      salt
    });

    res.status(201).json({
      success: true,
      data: {
        orderId,
        orderNumber,
        txnid,
        subtotal,
        shippingAmount,
        totalAmount,
        paymentGateway: {
          actionUrl: `${payuBaseUrl}/_payment`,
          params: {
            key,
            txnid,
            amount: amountFormatted,
            productinfo,
            firstname,
            email,
            phone,
            surl,
            furl,
            hash
          }
        }
      }
    });
  } catch (err) {
    try {
      await conn.rollback();
    } catch (_) {}
    conn.release();
    next(err);
  }
});

module.exports = router;