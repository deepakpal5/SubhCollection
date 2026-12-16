const crypto = require('crypto');
const express = require('express');
const pool = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const PAYU_KEY = (process.env.PAYU_MERCHANT_KEY || '').trim();
const PAYU_SALT = (process.env.PAYU_MERCHANT_SALT || '').trim();
const PAYU_BASE = (process.env.PAYU_BASE_URL || 'https://secure.payu.in').replace(/\/+$/, '');
const BACKEND_URL = (process.env.BACKEND_URL || 'http://localhost:5000').replace(/\/+$/, '');
const FRONTEND_URL = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');

function sha512(str) {
  return crypto.createHash('sha512').update(str).digest('hex');
}

function buildRequestHash({
  key,
  txnid,
  amount,
  productinfo,
  firstname,
  email,
  udf1 = '',
  udf2 = '',
  udf3 = '',
  udf4 = '',
  udf5 = ''
}) {
  const hashString = `${key}|${txnid}|${amount}|${productinfo}|${firstname}|${email}|${udf1}|${udf2}|${udf3}|${udf4}|${udf5}||||||${PAYU_SALT}`;
  return sha512(hashString);
}






function parseItemsSnapshot(order) {
  const candidates = [order.cart_items_json, order.items_json, order.order_items_json];
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) return parsed.items;
    } catch (_) {
      // Ignore malformed JSON
    }
  }
  return [];
}

async function materializeOrderItemsIfPaid(orderId) {
  if (!orderId) return;
  try {
    const [existing] = await pool.query(
      'SELECT id FROM order_items WHERE order_id = ? LIMIT 1',
      [orderId]
    );
    if (existing.length > 0) return;

    const [orderRows] = await pool.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]);
    if (!orderRows.length) return;

    const items = parseItemsSnapshot(orderRows[0]);
    if (!items.length) return;

    for (const item of items) {
      const qty = Math.max(1, Number(item.quantity || 1));
      const unitPrice = Number(item.unit_price ?? item.price ?? 0);
      const lineTotal = Number(item.line_total ?? (unitPrice * qty).toFixed(2));

      await pool.query(
        `INSERT INTO order_items (
          order_id, product_id, sku, product_title, variant_label, unit_price, quantity, line_total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          item.product_id ? Number(item.product_id) : null,
          item.sku ? String(item.sku) : null,
          String(item.product_title || item.title || 'Item'),
          String(item.variant_label || 'Standard'),
          unitPrice,
          qty,
          lineTotal
        ]
      );
    }
  } catch (err) {
    console.error('Failed to materialize order_items after payment:', err.message);
  }
}




async function clearUserCartByOrderId(orderId) {
  if (!orderId) return;
  try {
    const [orderRows] = await pool.query('SELECT user_id FROM orders WHERE id = ? LIMIT 1', [orderId]);
    const userId = Number(orderRows?.[0]?.user_id || 0);
    if (!userId) return;

    const attempts = [
      ['DELETE FROM cart_items WHERE user_id = ?', [userId]],
      ['DELETE FROM cart_items WHERE customer_id = ?', [userId]],
      [
        `DELETE ci FROM cart_items ci
         JOIN carts c ON c.id = ci.cart_id
         WHERE c.user_id = ?`,
        [userId]
      ],
      ['DELETE FROM carts WHERE user_id = ?', [userId]]
    ];

    for (const [sql, params] of attempts) {
      try {
        await pool.query(sql, params);
      } catch (err) {
        if (err && (err.code === 'ER_NO_SUCH_TABLE' || err.code === 'ER_BAD_FIELD_ERROR')) {
          continue;
        }
        throw err;
      }
    }
  } catch (err) {
    console.error('Failed to clear cart after payment:', err.message);
  }
}

function verifyResponseHash(body) {
  const status = body.status || '';
  const udf1 = body.udf1 || '';
  const udf2 = body.udf2 || '';
  const udf3 = body.udf3 || '';
  const udf4 = body.udf4 || '';
  const udf5 = body.udf5 || '';
  const email = body.email || '';
  const firstname = body.firstname || '';
  const productinfo = body.productinfo || '';
  const amount = body.amount || '';
  const txnid = body.txnid || '';
  const key = body.key || PAYU_KEY;

  const reverseString = `${PAYU_SALT}|${status}||||||${udf5}|${udf4}|${udf3}|${udf2}|${udf1}|${email}|${firstname}|${productinfo}|${amount}|${txnid}|${key}`;
  const expected = sha512(reverseString);
  const received = String(body.hash || '').toLowerCase();
  if (!received || expected.length !== received.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

async function updateOrderPaymentSafe(orderId, fields) {
  try {
    await pool.query(
      `UPDATE orders
       SET txnid = COALESCE(?, txnid),
           payment_status = COALESCE(?, payment_status),
           order_status = COALESCE(?, order_status),
           status = COALESCE(?, status)
       WHERE id = ?`,
      [
        fields.txnid ?? null,
        fields.payment_status ?? null,
        fields.order_status ?? null,
        fields.status ?? null,
        orderId
      ]
    );
  } catch (err) {
    if (err && err.code === 'ER_BAD_FIELD_ERROR') {
      await pool.query(
        `UPDATE orders
         SET payment_status = COALESCE(?, payment_status),
             order_status = COALESCE(?, order_status),
             status = COALESCE(?, status)
         WHERE id = ?`,
        [
          fields.payment_status ?? null,
          fields.order_status ?? null,
          fields.status ?? null,
          orderId
        ]
      );
      return;
    }
    throw err;
  }
}

// POST /api/payu/initiate
router.post('/initiate', requireAuth, async (req, res, next) => {
  try {
    if (!PAYU_KEY || !PAYU_SALT) {
      return res.status(500).json({
        success: false,
        message: 'PayU merchant key or salt is not configured.'
      });
    }

    const orderId = Number(req.body.order_id || req.body.orderId);
    if (!orderId) {
      return res.status(400).json({ success: false, message: 'order_id is required.' });
    }

    const [rows] = await pool.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

// console.log('rows ', rows);




    const order = rows[0];
// console.log('order ', order);

    const txnid = `SUBH${order.id}_${Date.now().toString().slice(-6)}`.slice(0, 25);
    const amount = Number(order.total_amount || req.body.amount || 0).toFixed(2);
    const productinfo = String(
      req.body.productinfo || `Subh Collection Order #${order.order_number || order.id}`
    ).slice(0, 100);
    const firstname = String(
      req.body.firstname || order.customer_name || 'Customer'
    )
      .trim()
      .split(/\s+/)[0];
    const email = String(
      req.body.email || order.customer_email || req.user?.email || 'customer@subhcollection.com'
    ).trim();
    const phone = String(req.body.phone || order.customer_mobile || '9999999999').trim();
    const udf1 = String(order.id);

    await updateOrderPaymentSafe(order.id, {
      txnid,
      payment_status: 'PENDING'
    });
// console.log('amount ', amount);
    const hash = buildRequestHash({
      key: PAYU_KEY,
      txnid,
      amount,
      productinfo,
      firstname,
      email,
      udf1
    });

    res.json({
      success: true,
      data: {
        action: `${PAYU_BASE}/_payment`,
        params: {
          key: PAYU_KEY,
          txnid,
          amount,
          productinfo,
          firstname,
          email,
          phone,
          udf1,
          surl: `${BACKEND_URL}/api/payu/callback`,
          furl: `${BACKEND_URL}/api/payu/callback`,
          hash
        }
      }
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/payu/callback (surl & furl)
router.post('/callback', async (req, res, next) => {
  try {
    const payload = req.body || {};
    const validHash = verifyResponseHash(payload);
    const orderId = Number(payload.udf1 || 0);
    const txnid = String(payload.txnid || '');
    const mihpayid = String(payload.mihpayid || '');
    const isSuccess = validHash && String(payload.status || '').toLowerCase() === 'success';

    if (orderId) {
      await updateOrderPaymentSafe(orderId, {
        txnid: txnid || null,
        payment_status: isSuccess ? 'PAID' : 'FAILED',
        order_status: isSuccess ? 'CONFIRMED' : null,
        status: isSuccess ? 'Confirmed' : null
      });

      if (isSuccess) {
        await clearUserCartByOrderId(orderId);
      }
    }

    const redirectUrl = new URL(`${FRONTEND_URL}/payment-confirmation`);
    if (orderId) redirectUrl.searchParams.set('orderId', String(orderId));
    if (txnid) redirectUrl.searchParams.set('txnid', txnid);
    if (mihpayid) redirectUrl.searchParams.set('mihpayid', mihpayid);
    redirectUrl.searchParams.set('status', isSuccess ? 'success' : 'failed');

    return res.redirect(302, redirectUrl.toString());
  } catch (err) {
    next(err);
  }
});

// POST /api/payu/webhook
router.post('/webhook', async (req, res, next) => {
  try {
    const payload = req.body || {};
    const validHash = verifyResponseHash(payload);
    const orderId = Number(payload.udf1 || 0);
    const txnid = String(payload.txnid || '');
    const isSuccess = validHash && String(payload.status || '').toLowerCase() === 'success';

    if (orderId) {
      await updateOrderPaymentSafe(orderId, {
        txnid: txnid || null,
        payment_status: isSuccess ? 'PAID' : 'FAILED',
        order_status: isSuccess ? 'CONFIRMED' : null,
        status: isSuccess ? 'Confirmed' : null
      });

      if (isSuccess) {
        await clearUserCartByOrderId(orderId);
      }
    }

    return res.status(200).json({ received: true, status: isSuccess ? 'PAID' : 'FAILED' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;