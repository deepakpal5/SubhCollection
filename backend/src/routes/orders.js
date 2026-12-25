const express = require('express');
const pool = require('../config/db');
const { parseJsonSafe, requireAuth } = require('../middleware/auth');
const { computeCartBilling } = require('../utils/billing');

const router = express.Router();
router.use(requireAuth);

function generateOrderNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `SUBH-${y}${m}${d}-${rand}`;
}

function isOrderPaid(order) {
  const payStatus = String(order?.payment_status || '').toUpperCase();
  const ordStatus = String(order?.order_status || '').toUpperCase();
  return payStatus === 'PAID' || ordStatus === 'CONFIRMED';
}

function extractSnapshotItems(order) {
  const candidates = [order?.cart_items_json, order?.items_json, order?.order_items_json];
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

  const addrObj = parseJsonSafe(order?.shipping_address_json, {});
  if (addrObj && Array.isArray(addrObj._items) && addrObj._items.length > 0) {
    return addrObj._items;
  }

  return [];
}

function normalizeProductVariants(prod) {
  const rawVariants = parseJsonSafe(prod.variants_json, []);
  if (!Array.isArray(rawVariants)) return [];

  return rawVariants.map((v, idx) => {
    if (typeof v === 'object' && v !== null) {
      const mrp = Number(v.mrp_price ?? v.mrp ?? v.price ?? 0);
      const saleRaw = v.sale_price;
      const salePrice =
        saleRaw !== null && saleRaw !== undefined && saleRaw !== '' && Number(saleRaw) > 0
          ? Number(saleRaw)
          : null;
      return {
        id: Number(v.id || Number(prod.id) * 100 + idx + 1),
        sku: v.sku || `${prod.sku}-V${idx + 1}`,
        variant_label: v.variant_label || v.label || `Option ${idx + 1}`,
        color: v.color || null,
        price: mrp,
        sale_price: salePrice,
        stock_qty: Number(v.stock_qty ?? v.stock ?? 0),
        weight_grams: Number(v.weight_grams ?? prod.weight_grams ?? 250)
      };
    }

    return {
      id: Number(prod.id) * 100 + idx + 1,
      sku: `${prod.sku}-V${idx + 1}`,
      variant_label: String(v),
      color: null,
      price: 0,
      sale_price: null,
      stock_qty: 0,
      weight_grams: Number(prod.weight_grams ?? 250)
    };
  });
}

function resolveVariantForOrderItem(prod, rawItem, variants) {
  const requestedVariantId =
    rawItem.variant_id !== undefined && rawItem.variant_id !== null
      ? Number(rawItem.variant_id)
      : null;
  const requestedLabel = String(rawItem.variant_label || '').trim().toLowerCase();
  const requestedSku = String(rawItem.sku || '').trim().toLowerCase();

  let variantIndex = -1;

  if (requestedVariantId !== null && Number.isFinite(requestedVariantId)) {
    variantIndex = variants.findIndex((v) => Number(v.id) === requestedVariantId);
  }
  if (variantIndex === -1 && requestedSku) {
    variantIndex = variants.findIndex((v) => String(v.sku || '').toLowerCase() === requestedSku);
  }
  if (variantIndex === -1 && requestedLabel) {
    variantIndex = variants.findIndex(
      (v) => String(v.variant_label || '').toLowerCase() === requestedLabel
    );
  }
  if (variantIndex === -1 && variants.length > 0) {
    variantIndex = 0;
  }

  if (variantIndex >= 0) {
    const variant = variants[variantIndex];
    const effectivePrice =
      variant.sale_price !== null && variant.sale_price > 0
        ? variant.sale_price
        : variant.price;
    return {
      variantIndex,
      variantId: variant.id,
      sku: variant.sku || prod.sku,
      variantLabel: variant.variant_label || 'Standard',
      unitPrice: Number(effectivePrice || 0),
      stockQty: Number(variant.stock_qty ?? 0),
      weightGrams: Number(variant.weight_grams ?? prod.weight_grams ?? 250)
    };
  }

  const specs = parseJsonSafe(prod.specs_json, {});
  const fallbackPrice = Number(specs.sale_price ?? specs.price ?? 0);
  const fallbackStock = Number(specs.stock_qty ?? 0);

  return {
    variantIndex: -1,
    variantId: null,
    sku: prod.sku,
    variantLabel: String(rawItem.variant_label || 'Standard').trim() || 'Standard',
    unitPrice: fallbackPrice,
    stockQty: fallbackStock,
    weightGrams: Number(prod.weight_grams ?? 250)
  };
}

async function ensureOrderItemsMaterialized(conn, orderId, orderRow) {
  if (!orderId || !isOrderPaid(orderRow)) return;

  const [existing] = await conn.query(
    'SELECT id FROM order_items WHERE order_id = ? LIMIT 1',
    [orderId]
  );
  if (existing.length > 0) return;

  const items = extractSnapshotItems(orderRow);
  for (const item of items) {
    const qty = Math.max(1, Number(item.quantity || 1));
    const unitPrice = Number(item.unit_price ?? item.price ?? 0);
    const lineTotal = Number(item.line_total ?? (unitPrice * qty).toFixed(2));

    await conn.query(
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
}

async function attachItemsAndFormat(orders) {
  if (!orders.length) return [];

  for (const o of orders) {
    if (isOrderPaid(o)) {
      await ensureOrderItemsMaterialized(pool, o.id, o);
    }
  }

  const orderIds = orders.map((o) => o.id);
  const [items] = await pool.query(
    `SELECT order_id, product_id, sku, product_title, variant_label, unit_price, quantity, line_total
     FROM order_items
     WHERE order_id IN (?)
     ORDER BY id ASC`,
    [orderIds]
  );

  const map = new Map();
  for (const item of items) {
    if (!map.has(item.order_id)) map.set(item.order_id, []);
    map.get(item.order_id).push({
      ...item,
      unit_price: Number(item.unit_price),
      line_total: Number(item.line_total)
    });
  }

  return orders.map((o) => {
    const rawAddr = parseJsonSafe(o.shipping_address_json, {});
    const { _items, ...addr } = rawAddr && typeof rawAddr === 'object' ? rawAddr : {};
    const formattedAddress = [
      addr.line1 || addr.addressLine1,
      addr.line2 || addr.addressLine2,
      addr.city,
      addr.state,
      addr.pincode
    ]
      .filter(Boolean)
      .join(', ');

    const resolvedItems =
      map.get(o.id) && map.get(o.id).length > 0
        ? map.get(o.id)
        : !isOrderPaid(o)
        ? extractSnapshotItems(o).map((it) => ({
            product_id: it.product_id ? Number(it.product_id) : null,
            sku: it.sku || null,
            product_title: it.product_title || it.title || 'Item',
            variant_label: it.variant_label || 'Standard',
            unit_price: Number(it.unit_price ?? it.price ?? 0),
            quantity: Number(it.quantity || 1),
            line_total: Number(
              it.line_total ??
                (Number(it.unit_price ?? it.price ?? 0) * Number(it.quantity || 1)).toFixed(2)
            )
          }))
        : [];

    return {
      ...o,
      order_status: String(o.order_status || '').toLowerCase(),
      payment_status: String(o.payment_status || '').toLowerCase(),
      subtotal_amount: Number(o.subtotal_amount),
      shipping_amount: Number(o.shipping_amount),
      discount_amount: Number(o.discount_amount),
      total_amount: Number(o.total_amount),
      shipping_address_obj: addr,
      shipping_name: o.customer_name,
      shipping_phone: o.customer_mobile,
      shipping_address: formattedAddress,
      tracking_awb: o.tracking_number || null,
      items: resolvedItems
    };
  });
}

router.get('/my', async (req, res, next) => {
  try {
    const [orders] = await pool.query(
      'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC',
      [req.user.id]
    );
    res.json({ success: true, data: await attachItemsAndFormat(orders) });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    const [rows] = await pool.query('SELECT * FROM orders WHERE id = ? AND user_id = ? LIMIT 1', [
      orderId,
      req.user.id
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }
    const [enriched] = await attachItemsAndFormat([rows[0]]);
    res.json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const {
      customer_name,
      customer_email,
      customer_mobile,
      shipping_name,
      shipping_phone,
      shipping_address,
      shipping_address_json,
      notes,
      items = []
    } = req.body;

    const finalName = String(customer_name || shipping_name || req.user.name || '').trim();
    const finalEmail = String(customer_email || req.user.email || '').trim();
    const finalMobile = String(customer_mobile || shipping_phone || req.user.mobile || '').trim();

    if (!finalName || !finalEmail || !finalMobile || !Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: 'Customer contact details and cart items are required.' });
    }

    await conn.beginTransaction();

    const preparedItems = [];

    for (const raw of items) {
      const productId = Number(raw.product_id);
      const qty = Number(raw.quantity || 1);
      if (!Number.isInteger(productId) || qty <= 0) {
        await conn.rollback();
        return res
          .status(400)
          .json({ success: false, message: 'Invalid product or quantity in cart.' });
      }

      const [prodRows] = await conn.query(
        `SELECT
           p.id,
           p.sku,
           p.title,
           p.variants_json,
           p.specs_json,
           p.weight_grams,
           p.is_active,
           c.slug AS category_slug,
           c.name AS category_name
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.id = ?
         FOR UPDATE`,
        [productId]
      );
      if (prodRows.length === 0 || Number(prodRows[0].is_active) !== 1) {
        await conn.rollback();
        return res
          .status(400)
          .json({ success: false, message: `Product #${productId} is unavailable.` });
      }

      const prod = prodRows[0];
      const variants = normalizeProductVariants(prod);
      const resolved = resolveVariantForOrderItem(prod, raw, variants);

      if (resolved.stockQty < qty) {
        await conn.rollback();
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${prod.title} (${resolved.variantLabel}).`
        });
      }

      if (resolved.variantIndex >= 0) {
        const rawVariants = parseJsonSafe(prod.variants_json, []);
        if (Array.isArray(rawVariants) && typeof rawVariants[resolved.variantIndex] === 'object') {
          const currentStock = Number(
            rawVariants[resolved.variantIndex].stock_qty ??
              rawVariants[resolved.variantIndex].stock ??
              resolved.stockQty
          );
          rawVariants[resolved.variantIndex] = {
            ...rawVariants[resolved.variantIndex],
            stock_qty: Math.max(0, currentStock - qty)
          };
          await conn.query('UPDATE products SET variants_json = ? WHERE id = ?', [
            JSON.stringify(rawVariants),
            prod.id
          ]);
        }
      }

      const lineTotal = Number((resolved.unitPrice * qty).toFixed(2));

      preparedItems.push({
        product_id: prod.id,
        variant_id: resolved.variantId,
        sku: resolved.sku,
        product_title: prod.title,
        variant_label: resolved.variantLabel,
        unit_price: resolved.unitPrice,
        quantity: qty,
        line_total: lineTotal,
        weight_grams: resolved.weightGrams,
        category_slug: prod.category_slug || '',
        category_name: prod.category_name || ''
      });
    }

    // Calculate subtotal, GST, shipping, and grandTotal from DB billing_config
    const billing = await computeCartBilling(preparedItems);
    const subtotal = Number(billing.subtotal.toFixed(2));
    const shippingFee = Number(billing.shippingAmount.toFixed(2));
    const totalAmount = Number(billing.grandTotal.toFixed(2));
    const orderNumber = generateOrderNumber();

    const baseAddr =
      shipping_address_json && typeof shipping_address_json === 'object'
        ? shipping_address_json
        : {
            full_name: finalName,
            phone: finalMobile,
            line1: String(shipping_address || '').trim(),
            country: 'India'
          };

    const addrPayloadWithSnapshot = {
      ...baseAddr,
      _items: preparedItems
    };

    const [insertRes] = await conn.query(
      `INSERT INTO orders (
        order_number, user_id, customer_name, customer_email, customer_mobile,
        shipping_address_json, subtotal_amount, shipping_amount, discount_amount,
        total_amount, currency, order_status, payment_status, payment_gateway,
        notes, status, stock_deducted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.00, ?, 'INR', 'PENDING', 'PENDING', 'PAYU', ?, 'Pending', 1)`,
      [
        orderNumber,
        req.user.id,
        finalName,
        finalEmail,
        finalMobile,
        JSON.stringify(addrPayloadWithSnapshot),
        subtotal,
        shippingFee,
        totalAmount,
        notes ? String(notes).trim() : null
      ]
    );

    const orderId = insertRes.insertId;

    // Optional snapshot column if present; order_items rows are deferred until payment succeeds
    try {
      await conn.query('UPDATE orders SET cart_items_json = ? WHERE id = ?', [
        JSON.stringify(preparedItems),
        orderId
      ]);
    } catch (err) {
      if (!err || err.code !== 'ER_BAD_FIELD_ERROR') {
        throw err;
      }
    }

    await conn.commit();

    const [createdRows] = await pool.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]);
    const [enriched] = await attachItemsAndFormat([createdRows[0]]);
    res.status(201).json({ success: true, data: enriched });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

router.patch('/:id/cancel', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const orderId = Number(req.params.id);
    await conn.beginTransaction();

    const [rows] = await conn.query(
      'SELECT * FROM orders WHERE id = ? AND user_id = ? FOR UPDATE',
      [orderId, req.user.id]
    );
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const order = rows[0];
    if (!['PENDING', 'CONFIRMED'].includes(String(order.order_status).toUpperCase())) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: `Order cannot be cancelled in status ${order.order_status}.`
      });
    }

    if (Number(order.stock_deducted) === 1) {
      const [dbItems] = await conn.query(
        'SELECT product_id, variant_label, quantity FROM order_items WHERE order_id = ?',
        [orderId]
      );
      const restoreItems = dbItems.length > 0 ? dbItems : extractSnapshotItems(order);
      for (const item of restoreItems) {
        if (!item.product_id) continue;
        const qty = Number(item.quantity || 1);
        const [prodRows] = await conn.query(
          'SELECT id, variants_json FROM products WHERE id = ? FOR UPDATE',
          [Number(item.product_id)]
        );
        if (prodRows.length === 0) continue;

        const rawVariants = parseJsonSafe(prodRows[0].variants_json, []);
        if (Array.isArray(rawVariants) && rawVariants.length > 0) {
          const targetLabel = String(item.variant_label || '').trim().toLowerCase();
          const idx = rawVariants.findIndex(
            (v) =>
              (item.variant_id && Number(v?.id) === Number(item.variant_id)) ||
              (targetLabel &&
                String(v?.variant_label || v?.label || '').toLowerCase() === targetLabel)
          );
          const restoreIdx = idx >= 0 ? idx : 0;
          if (typeof rawVariants[restoreIdx] === 'object' && rawVariants[restoreIdx] !== null) {
            const currentStock = Number(
              rawVariants[restoreIdx].stock_qty ?? rawVariants[restoreIdx].stock ?? 0
            );
            rawVariants[restoreIdx] = {
              ...rawVariants[restoreIdx],
              stock_qty: currentStock + qty
            };
            await conn.query('UPDATE products SET variants_json = ? WHERE id = ?', [
              JSON.stringify(rawVariants),
              prodRows[0].id
            ]);
          }
        }
      }
    }

    const nextPayStatus =
      String(order.payment_status).toUpperCase() === 'PAID' ? 'REFUNDED' : 'CANCELLED';
    await conn.query(
      `UPDATE orders
       SET order_status = 'CANCELLED', payment_status = ?, status = 'Cancelled', stock_deducted = 0
       WHERE id = ?`,
      [nextPayStatus, orderId]
    );

    await conn.commit();
    res.json({ success: true, data: { cancelled: true, order_id: orderId } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;