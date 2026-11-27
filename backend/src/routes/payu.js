const express = require('express');
const pool = require('../config/db');
const { verifyPayuResponseHash } = require('../utils/payuHash');

const router = express.Router();

// POST /api/payu/callback
// Receives PayU surl / furl / webhook POST form or JSON payload
router.post('/callback', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const payload = req.body || {};
    const {
      txnid,
      mihpayid,
      mode,
      status,
      amount
    } = payload;

    if (!txnid) {
      conn.release();
      return res.status(400).json({ success: false, message: 'Missing txnid' });
    }

    const isHashValid = verifyPayuResponseHash(payload, process.env.PAYU_MERCHANT_SALT);

    await conn.beginTransaction();

    const [[payment]] = await conn.query(
      `SELECT p.id, p.order_id, p.amount, p.status AS payment_status, o.order_status, o.order_number
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       WHERE p.txnid = ?
       FOR UPDATE`,
      [txnid]
    );

    if (!payment) {
      await conn.rollback();
      conn.release();
      return res.status(404).json({ success: false, message: 'Transaction not found' });
    }

    // Idempotency guard: already settled
    if (payment.payment_status === 'success' && payment.order_status === 'paid') {
      await conn.commit();
      conn.release();
      return res.redirect(
        `${process.env.FRONTEND_URL}/order-status?order=${encodeURIComponent(payment.order_number)}&status=success`
      );
    }

    const paidAmountMatches = amount !== undefined && Number(amount).toFixed(2) === Number(payment.amount).toFixed(2);
    const isSuccess = isHashValid && paidAmountMatches && String(status).toLowerCase() === 'success';

    if (isSuccess) {
      await conn.query(
        `UPDATE payments
         SET status = 'success', mihpayid = ?, payment_mode = ?, raw_response = ?
         WHERE id = ?`,
        [mihpayid || null, mode || null, JSON.stringify(payload), payment.id]
      );

      await conn.query(
        `UPDATE orders SET order_status = 'paid' WHERE id = ?`,
        [payment.order_id]
      );

      await conn.commit();
      conn.release();

      return res.redirect(
        `${process.env.FRONTEND_URL}/order-status?order=${encodeURIComponent(payment.order_number)}&status=success`
      );
    }

    // Payment failed, cancelled, or hash/amount mismatch -> mark failed & restore stock once
    await conn.query(
      `UPDATE payments
       SET status = 'failed', mihpayid = ?, payment_mode = ?, raw_response = ?
       WHERE id = ?`,
      [mihpayid || null, mode || null, JSON.stringify(payload), payment.id]
    );

    if (payment.order_status === 'pending_payment') {
      const [orderItems] = await conn.query(
        'SELECT variant_id, quantity FROM order_items WHERE order_id = ?',
        [payment.order_id]
      );
      for (const item of orderItems) {
        await conn.query(
          'UPDATE product_variants SET stock_qty = stock_qty + ? WHERE id = ?',
          [item.quantity, item.variant_id]
        );
      }
      await conn.query(
        `UPDATE orders SET order_status = 'cancelled' WHERE id = ?`,
        [payment.order_id]
      );
    }

    await conn.commit();
    conn.release();

    return res.redirect(
      `${process.env.FRONTEND_URL}/order-status?order=${encodeURIComponent(payment.order_number)}&status=failed`
    );
  } catch (err) {
    try {
      await conn.rollback();
    } catch (_) {}
    conn.release();
    next(err);
  }
});

// GET /api/payu/verify/:txnid
// Lets the frontend verify current order/payment state from the backend
router.get('/verify/:txnid', async (req, res, next) => {
  try {
    const { txnid } = req.params;
    const [[row]] = await pool.query(
      `SELECT
         p.txnid,
         p.mihpayid,
         p.payment_mode,
         p.amount,
         p.status AS payment_status,
         o.order_number,
         o.order_status,
         o.total_amount,
         o.created_at
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       WHERE p.txnid = ?`,
      [txnid]
    );

    if (!row) {
      return res.status(404).json({ success: false, message: 'Transaction not found' });
    }

    res.json({ success: true, data: row });
  } catch (err) {
    next(err);
  }
});




// POST /api/payu/dummy-verify
// Body: { txnid, outcome: 'success' | 'failed', payment_mode?: 'UPI' | 'CARD' | 'NETBANKING' }
router.post('/dummy-verify', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { txnid, outcome, payment_mode = 'DUMMY_UPI' } = req.body || {};

    if (!txnid || !['success', 'failed'].includes(outcome)) {
      conn.release();
      return res.status(400).json({
        success: false,
        message: 'txnid and valid outcome ("success" or "failed") are required'
      });
    }

    await conn.beginTransaction();

    const [[payment]] = await conn.query(
      `SELECT p.id, p.order_id, p.amount, p.status AS payment_status, o.order_status, o.order_number
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       WHERE p.txnid = ?
       FOR UPDATE`,
      [txnid]
    );

    if (!payment) {
      await conn.rollback();
      conn.release();
      return res.status(404).json({ success: false, message: 'Transaction not found' });
    }

    if (payment.payment_status === 'success' && payment.order_status === 'paid') {
      await conn.commit();
      conn.release();
      return res.json({
        success: true,
        data: {
          txnid,
          orderNumber: payment.order_number,
          payment_status: 'success',
          order_status: 'paid'
        }
      });
    }

    const dummyRefId = `DUMMY_${Date.now()}`;

    if (outcome === 'success') {
      await conn.query(
        `UPDATE payments
         SET status = 'success', mihpayid = ?, payment_mode = ?, raw_response = ?
         WHERE id = ?`,
        [dummyRefId, payment_mode, JSON.stringify({ simulated: true, outcome }), payment.id]
      );

      await conn.query(
        `UPDATE orders SET order_status = 'paid' WHERE id = ?`,
        [payment.order_id]
      );

      await conn.commit();
      conn.release();

      return res.json({
        success: true,
        data: {
          txnid,
          mihpayid: dummyRefId,
          orderNumber: payment.order_number,
          payment_status: 'success',
          order_status: 'paid'
        }
      });
    }

    // Outcome === 'failed' -> mark failed & restore reserved stock once
    await conn.query(
      `UPDATE payments
       SET status = 'failed', mihpayid = ?, payment_mode = ?, raw_response = ?
       WHERE id = ?`,
      [dummyRefId, payment_mode, JSON.stringify({ simulated: true, outcome }), payment.id]
    );

    if (payment.order_status === 'pending_payment') {
      const [orderItems] = await conn.query(
        'SELECT variant_id, quantity FROM order_items WHERE order_id = ?',
        [payment.order_id]
      );
      for (const item of orderItems) {
        await conn.query(
          'UPDATE product_variants SET stock_qty = stock_qty + ? WHERE id = ?',
          [item.quantity, item.variant_id]
        );
      }
      await conn.query(
        `UPDATE orders SET order_status = 'cancelled' WHERE id = ?`,
        [payment.order_id]
      );
    }

    await conn.commit();
    conn.release();

    res.json({
      success: true,
      data: {
        txnid,
        mihpayid: dummyRefId,
        orderNumber: payment.order_number,
        payment_status: 'failed',
        order_status: 'cancelled'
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