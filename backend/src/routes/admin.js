const express = require('express');
const multer = require('multer');
const pool = require('../config/db');
const { parseJsonSafe, requireAdmin } = require('../middleware/auth');
const { uploadImageToHostinger } = require('../utils/hostingerUpload');
const catalogRoutes = require('./catalog');

const router = express.Router();
router.use(requireAdmin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

function slugify(text, suffix = true) {
  const base =
    String(text || 'item')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item';
  return suffix ? `${base}-${Date.now().toString().slice(-4)}` : base;
}

function normalizeVariantList(rawVariants, fallbackSku, baseId = 1, defaultWeight = 150) {
  if (!Array.isArray(rawVariants)) return [];
  return rawVariants.map((v, idx) => {
    const mrp = Number(v.mrp_price ?? v.price ?? 0);
    const rawSale =
      v.sale_price !== null && v.sale_price !== undefined && v.sale_price !== ''
        ? Number(v.sale_price)
        : null;

    return {
      id: Number(v.id || baseId * 100 + idx + 1),
      sku: String(v.sku || `${fallbackSku}-V${idx + 1}`).trim(),
      variant_label: String(v.variant_label || v.label || `Option ${idx + 1}`).trim(),
      color: v.color ? String(v.color).trim() : null,
      price: mrp,
      sale_price: rawSale !== null && rawSale > 0 ? rawSale : null,
      stock_qty: Math.max(0, Number(v.stock_qty ?? v.stock ?? 0)),
      weight_grams: Number(v.weight_grams ?? defaultWeight)
    };
  });
}

function resolveVariants(product) {
  if (typeof catalogRoutes.buildVariantsForProduct === 'function') {
    return catalogRoutes.buildVariantsForProduct(product);
  }
  const parsed = parseJsonSafe(product.variants_json, []);
  return normalizeVariantList(parsed, product.sku, Number(product.id || 1), Number(product.weight_grams || 150));
}

function formatAdminProduct(product) {
  const variants = resolveVariants(product);
  const rawImages = parseJsonSafe(product.images_json, []);
  const images = Array.isArray(rawImages)
    ? rawImages
        .map((img) => (typeof img === 'string' ? img : img?.image_url || img?.url || ''))
        .filter(Boolean)
    : [];
  const specs = parseJsonSafe(product.specs_json, {});
  const totalStock = variants.reduce(
    (sum, v) => sum + Number(v.stock_qty ?? 0),
    0
  );

  return {
    id: product.id,
    category_id: product.category_id,
    category_name: product.category_name || 'General',
    category_slug: product.category_slug || null,
    sku: product.sku,
    title: product.title,
    slug: product.slug,
    short_description: product.short_description,
    description: product.description,
    weight_grams: Number(product.weight_grams || 150),
    primary_image: images[0] || null,
    images,
    specs,
    care_instructions: specs?.care_instructions || '',
    variants,
    total_stock: totalStock,
    is_fragile: Number(product.is_fragile || 0),
    is_featured: Number(product.is_featured || 0),
    is_active: Number(product.is_active || 0),
    created_at: product.created_at,
    updated_at: product.updated_at
  };
}

const PUBLIC_ASSET_BASE = (
  process.env.PUBLIC_BASE_URL || 'https://subhcollection.com'
).replace(/\/+$/, '');

function normalizeSubhImageUrl(rawUrl, category = 'products') {
  const val = String(rawUrl || '').trim();
  if (!val) return '';

  if (/^https?:\/\/(www\.)?subhcollection\.com\/images\//i.test(val)) {
    return val;
  }

  const imagesMatch = val.match(/\/images\/(.+)$/i);
  if (imagesMatch && imagesMatch[1]) {
    return `${PUBLIC_ASSET_BASE}/images/${imagesMatch[1].replace(/^\/+/, '')}`;
  }

  if (!/^https?:\/\//i.test(val)) {
    const cleanCat = slugify(category || 'products', false);
    const cleanFile = val.replace(/^\/+/, '');
    return `${PUBLIC_ASSET_BASE}/images/${cleanCat}/${cleanFile}`;
  }

  return val;
}

async function handleImageUpload(req, res, next) {
  try {
    const category = req.body.category || req.query.category || 'products';
    const result = await uploadImageToHostinger({ file: req.file, category });
    const rawReturned =
      result?.url || result?.image_url || result?.fileUrl || result?.path || '';
    const finalUrl = normalizeSubhImageUrl(rawReturned, category);

    res.status(201).json({
      success: true,
      data: {
        ...result,
        url: finalUrl,
        image_url: finalUrl
      }
    });
  } catch (err) {
    next(err);
  }
}

router.post('/upload-image', upload.single('image'), handleImageUpload);
router.post('/upload', upload.single('image'), handleImageUpload);

router.get('/stats', async (req, res, next) => {
  try {
    const [[usersRow]] = await pool.query('SELECT COUNT(*) AS total_users FROM users');
    const [[prodsRow]] = await pool.query(
      'SELECT COUNT(*) AS total_products FROM products WHERE is_active = 1'
    );
    const [[ordersRow]] = await pool.query(`
      SELECT
        COUNT(*) AS total_orders,
        COALESCE(SUM(CASE WHEN order_status NOT IN ('CANCELLED', 'REFUNDED') THEN total_amount ELSE 0 END), 0) AS total_revenue
      FROM orders
    `);

    res.json({
      success: true,
      data: {
        total_users: Number(usersRow.total_users || 0),
        total_products: Number(prodsRow.total_products || 0),
        total_orders: Number(ordersRow.total_orders || 0),
        total_revenue: Number(ordersRow.total_revenue || 0)
      }
    });
  } catch (err) {
    next(err);
  }
});

router.post('/categories', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const description = String(req.body.description || '').trim() || null;
    const imageUrl = String(req.body.image_url || '').trim() || null;
    const sortOrder = Number(req.body.sort_order || 0);

    if (!name) {
      return res.status(400).json({ success: false, message: 'Category name is required.' });
    }

    const slug = slugify(name, false);
    const [result] = await pool.query(
      `INSERT INTO categories (name, slug, description, image_url, is_active, sort_order)
       VALUES (?, ?, ?, ?, 1, ?)`,
      [name, slug, description, imageUrl, sortOrder]
    );

    const [rows] = await pool.query('SELECT * FROM categories WHERE id = ? LIMIT 1', [
      result.insertId
    ]);
    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/products', async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.*, c.name AS category_name, c.slug AS category_slug
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      ORDER BY p.id DESC
    `);
    res.json({ success: true, data: rows.map(formatAdminProduct) });
  } catch (err) {
    next(err);
  }
});

router.post('/products', async (req, res, next) => {
  try {
    const {
      category_id,
      sku,
      title,
      short_description,
      description,
      weight_grams = 150,
      variants_json,
      images_json,
      image_url,
      specs_json,
      is_fragile = 0,
      is_featured = 0
    } = req.body;

    if (!title || !String(title).trim()) {
      return res
        .status(400)
        .json({ success: false, message: 'Product title is required.' });
    }

    const finalSku = String(sku || '').trim() || `SUBH-${Date.now().toString().slice(-6)}`;
    const slug = slugify(title, true);
    const defaultWeight = Number(weight_grams || 150);

    let imagesArray = parseJsonSafe(images_json, []);
    if (!Array.isArray(imagesArray) || imagesArray.length === 0) {
      imagesArray = image_url ? [String(image_url).trim()] : [];
    }
    const catFolder = req.body.category_slug || 'products';
    imagesArray = imagesArray
      .map((u) => normalizeSubhImageUrl(u, catFolder))
      .filter(Boolean);

    const rawVariants = parseJsonSafe(variants_json, []);
    const variantsArray = normalizeVariantList(rawVariants, finalSku, 1, defaultWeight);

    if (variantsArray.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: 'At least one variant with price and stock is required.' });
    }

    const specsObj = parseJsonSafe(specs_json, {});

    const [result] = await pool.query(
      `INSERT INTO products (
        category_id, sku, title, slug, short_description, description,
        weight_grams, variants_json, images_json, specs_json,
        is_fragile, is_featured, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        category_id ? Number(category_id) : null,
        finalSku,
        String(title).trim(),
        slug,
        short_description ? String(short_description).trim() : null,
        description ? String(description).trim() : null,
        defaultWeight,
        JSON.stringify(variantsArray),
        JSON.stringify(imagesArray),
        JSON.stringify(specsObj),
        is_fragile ? 1 : 0,
        is_featured ? 1 : 0
      ]
    );

    const [rows] = await pool.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.id = ? LIMIT 1`,
      [result.insertId]
    );
    res.status(201).json({ success: true, data: formatAdminProduct(rows[0]) });
  } catch (err) {
    next(err);
  }
});

router.patch('/products/:id', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    const [rows] = await pool.query('SELECT * FROM products WHERE id = ? LIMIT 1', [productId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Product not found.' });
    }

    const current = rows[0];

    const title = req.body.title !== undefined ? String(req.body.title).trim() : current.title;
    const shortDescription =
      req.body.short_description !== undefined
        ? String(req.body.short_description).trim() || null
        : current.short_description;
    const description =
      req.body.description !== undefined ? String(req.body.description).trim() : current.description;
    const isActive =
      req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : current.is_active;

    let imagesArray = parseJsonSafe(current.images_json, []);
    if (req.body.image_url !== undefined) {
      const cleanUrl = normalizeSubhImageUrl(req.body.image_url, 'products');
      imagesArray = cleanUrl
        ? [cleanUrl, ...imagesArray.filter((u) => u !== cleanUrl)]
        : imagesArray;
    }

    let variantsArray = resolveVariants(current);
    if (req.body.variants_json !== undefined) {
      const parsed = parseJsonSafe(req.body.variants_json, []);
      variantsArray = normalizeVariantList(
        parsed,
        current.sku,
        productId,
        Number(current.weight_grams || 150)
      );
    } else if (req.body.sale_price !== undefined) {
      const nextSale =
        req.body.sale_price !== '' && req.body.sale_price !== null
          ? Number(req.body.sale_price)
          : null;
      variantsArray = variantsArray.map((v) => ({ ...v, sale_price: nextSale }));
    }

    const specsObj = parseJsonSafe(current.specs_json, {});
    if (req.body.care_instructions !== undefined) {
      specsObj.care_instructions = String(req.body.care_instructions || '').trim();
    }

    await pool.query(
      `UPDATE products
       SET title = ?, short_description = ?, description = ?,
           variants_json = ?, images_json = ?, specs_json = ?, is_active = ?
       WHERE id = ?`,
      [
        title,
        shortDescription,
        description,
        JSON.stringify(variantsArray),
        JSON.stringify(imagesArray),
        JSON.stringify(specsObj),
        isActive,
        productId
      ]
    );

    const [updatedRows] = await pool.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.id = ? LIMIT 1`,
      [productId]
    );
    res.json({ success: true, data: formatAdminProduct(updatedRows[0]) });
  } catch (err) {
    next(err);
  }
});

router.patch('/variants/:variantId/stock', async (req, res, next) => {
  try {
    const variantId = Number(req.params.variantId);
    const nextStock = Math.max(0, Number(req.body.stock_qty ?? 0));

    const [rows] = await pool.query('SELECT * FROM products');
    for (const product of rows) {
      const variants = resolveVariants(product);
      const idx = variants.findIndex((v) => Number(v.id) === variantId);
      if (idx >= 0) {
        variants[idx] = { ...variants[idx], stock_qty: nextStock };
        await pool.query(
          'UPDATE products SET variants_json = ? WHERE id = ?',
          [JSON.stringify(variants), product.id]
        );
        return res.json({ success: true, data: { variant_id: variantId, stock_qty: nextStock } });
      }
    }

    return res.status(404).json({ success: false, message: 'Variant not found.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    const [result] = await pool.query('DELETE FROM products WHERE id = ?', [productId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Product not found.' });
    }
    res.json({ success: true, message: `Product #${productId} deleted.` });
  } catch (err) {
    next(err);
  }
});

router.get('/orders', async (req, res, next) => {
  try {
    const [orders] = await pool.query('SELECT * FROM orders ORDER BY created_at DESC, id DESC');
    if (!orders.length) return res.json({ success: true, data: [] });

    const orderIds = orders.map((o) => o.id);
    const [items] = await pool.query('SELECT * FROM order_items WHERE order_id IN (?)', [orderIds]);
    const itemMap = new Map();
    for (const item of items) {
      if (!itemMap.has(item.order_id)) itemMap.set(item.order_id, []);
      itemMap.get(item.order_id).push(item);
    }

    res.json({
      success: true,
      data: orders.map((o) => ({
        ...o,
        shipping_address_obj: parseJsonSafe(o.shipping_address_json, {}),
        items: itemMap.get(o.id) || []
      }))
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/orders/:id/status', async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    const [rows] = await pool.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const current = rows[0];
    const nextOrderStatus = String(req.body.order_status || current.order_status).toUpperCase();
    const nextPaymentStatus = String(req.body.payment_status || current.payment_status).toUpperCase();
    const courierName =
      req.body.courier_name !== undefined ? req.body.courier_name : current.courier_name;
    const trackingNumber =
      req.body.tracking_number !== undefined
        ? req.body.tracking_number
        : req.body.tracking_awb !== undefined
          ? req.body.tracking_awb
          : current.tracking_number;
    const statusLabel = req.body.status || nextOrderStatus;

    await pool.query(
      `UPDATE orders
       SET order_status = ?, payment_status = ?, courier_name = ?, tracking_number = ?, status = ?
       WHERE id = ?`,
      [nextOrderStatus, nextPaymentStatus, courierName, trackingNumber, statusLabel, orderId]
    );

    const [updated] = await pool.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]);
    res.json({ success: true, data: updated[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;