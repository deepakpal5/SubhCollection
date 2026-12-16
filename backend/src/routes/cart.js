const express = require('express');
const crypto = require('crypto');
const pool = require('../config/db');
const { parseJsonSafe } = require('../middleware/auth');
const catalogRoutes = require('./catalog');

const router = express.Router();
const guestCartStore = new Map();

function resolveVariants(product) {
  if (typeof catalogRoutes.buildVariantsForProduct === 'function') {
    return catalogRoutes.buildVariantsForProduct(product);
  }
  const basePrice =
    product.sale_price !== null && product.sale_price !== undefined
      ? Number(product.sale_price)
      : Number(product.price);
  return [
    {
      id: Number(product.id) * 100 + 1,
      variant_label: 'Standard',
      price: basePrice,
      stock_qty: Number(product.stock_qty || 0),
      sku: product.sku
    }
  ];
}

function resolveSessionId(req, res) {
  let sid = String(req.headers['x-cart-session'] || '').trim();
  if (!sid) {
    sid = crypto.randomBytes(16).toString('hex');
  }
  res.setHeader('x-cart-session', sid);
  return sid;
}

async function readCartItems(req, res) {
  if (req.user) {
    const [rows] = await pool.query('SELECT cart_data FROM users WHERE id = ? LIMIT 1', [
      req.user.id
    ]);
    const parsed = parseJsonSafe(rows[0]?.cart_data, []);
    return Array.isArray(parsed) ? parsed : [];
  }
  const sid = resolveSessionId(req, res);
  return guestCartStore.get(sid) || [];
}

async function writeCartItems(req, res, items) {
  if (req.user) {
    await pool.query('UPDATE users SET cart_data = ? WHERE id = ?', [
      JSON.stringify(items),
      req.user.id
    ]);
    return;
  }
  const sid = resolveSessionId(req, res);
  guestCartStore.set(sid, items);
}

function buildCartPayload(items) {
  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unit_price || 0) * Number(item.quantity || 1),
    0
  );
  const total_items = items.reduce((sum, item) => sum + Number(item.quantity || 1), 0);
  return {
    items,
    subtotal: Number(subtotal.toFixed(2)),
    total_items
  };
}

async function findProductAndVariantByVariantId(variantId) {
  const [rows] = await pool.query('SELECT * FROM products WHERE is_active = 1');

  for (const product of rows) {
    const variants = resolveVariants(product);
    const matchedVariant = variants.find((v) => Number(v.id) === Number(variantId));
    if (matchedVariant) {
      return { product, variant: matchedVariant };
    }
  }

  return null;
}

router.get('/', async (req, res, next) => {
  try {
    const items = await readCartItems(req, res);
    res.json({ success: true, data: buildCartPayload(items) });
  } catch (err) {
    next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    await writeCartItems(req, res, items);
    res.json({ success: true, data: buildCartPayload(items) });
  } catch (err) {
    next(err);
  }
});

router.post('/items', async (req, res, next) => {
  try {
    const variantId = Number(req.body.variant_id);
    const quantity = Math.max(1, Number(req.body.quantity || 1));

    if (!Number.isInteger(variantId) || variantId <= 0) {
      return res.status(400).json({ success: false, message: 'Valid variant_id is required.' });
    }

    const found = await findProductAndVariantByVariantId(variantId);
    if (!found) {
      return res.status(404).json({ success: false, message: 'Product not found.' });
    }

    const { product, variant } = found;

    if (Number(variant.stock_qty) < quantity) {
      return res.status(400).json({ success: false, message: 'Insufficient stock available.' });
    }

    const images = parseJsonSafe(product.images_json, []);
    const items = await readCartItems(req, res);
    const existingIndex = items.findIndex((i) => Number(i.variant_id) === Number(variant.id));

    if (existingIndex >= 0) {
      const nextQty = Math.min(
        Number(variant.stock_qty),
        Number(items[existingIndex].quantity) + quantity
      );
      items[existingIndex].quantity = nextQty;
      items[existingIndex].line_total = Number((nextQty * Number(variant.sale_price !== null && variant.sale_price !== undefined ? variant.sale_price : variant.price)).toFixed(2));
    } else {


      
      items.push({
        id: variant.id,
        product_id: product.id,
        variant_id: variant.id,
        sku: variant.sku,
        title: product.title,
        product_title: product.title,
        variant_label: variant.variant_label,
        unit_price: Number(variant.sale_price !== null && variant.sale_price !== undefined ? variant.sale_price : variant.price),
        quantity,
        line_total: Number((quantity * Number(variant.sale_price !== null && variant.sale_price !== undefined ? variant.sale_price : variant.price)).toFixed(2)),
        image_url: (Array.isArray(images) && images[0]) || null,
        weight_grams: Number(product.weight_grams || 150)
      });
    }

    await writeCartItems(req, res, items);
    res.status(201).json({ success: true, data: buildCartPayload(items) });
  } catch (err) {
    next(err);
  }
});

router.patch('/items/:variantId', async (req, res, next) => {
  try {
    const variantId = Number(req.params.variantId);
    const quantity = Number(req.body.quantity);
    let items = await readCartItems(req, res);

    if (quantity <= 0) {
      items = items.filter((i) => Number(i.variant_id) !== variantId);
    } else {
      items = items.map((i) =>
        Number(i.variant_id) === variantId
          ? {
              ...i,
              quantity,
              line_total: Number((quantity * Number(i.unit_price)).toFixed(2))
            }
          : i
      );
    }

    await writeCartItems(req, res, items);
    res.json({ success: true, data: buildCartPayload(items) });
  } catch (err) {
    next(err);
  }
});

router.delete('/items/:variantId', async (req, res, next) => {
  try {
    const variantId = Number(req.params.variantId);
    const items = await readCartItems(req, res);
    const filtered = items.filter((i) => Number(i.variant_id) !== variantId);
    await writeCartItems(req, res, filtered);
    res.json({ success: true, data: buildCartPayload(filtered) });
  } catch (err) {
    next(err);
  }
});

router.delete('/', async (req, res, next) => {
  try {
    await writeCartItems(req, res, []);
    res.json({ success: true, data: buildCartPayload([]) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;






