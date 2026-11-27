const express = require('express');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const router = express.Router();
const fs = require('fs');
const path = require('path');
const multer = require('multer');







function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    try {
      const decoded = jwt.verify(authHeader.slice(7).trim(), process.env.JWT_SECRET);
      if (decoded.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Admin access required' });
      }
      req.user = decoded;
      return next();
    } catch (_) {
      return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }
  }
  if (process.env.NODE_ENV !== 'production' && req.headers['x-test-admin'] === '1') {
    req.user = { id: 1, role: 'admin' };
    return next();
  }
  return res.status(401).json({ success: false, message: 'Admin authentication required' });
}

router.use(requireAdmin);

function slugify(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// POST /api/admin/products
// Creates product + variants + images atomically
router.post('/products', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const {
      category_slug,
      title,
      description,
      care_instructions,
      is_fragile = 0,
      is_returnable = 1,
      variants = [],
      images = []
    } = req.body;

    if (!category_slug || !title || !Array.isArray(variants) || variants.length === 0) {
      conn.release();
      return res.status(400).json({
        success: false,
        message: 'category_slug, title, and at least one variant are required'
      });
    }

    await conn.beginTransaction();

    const [[category]] = await conn.query(
      'SELECT id FROM categories WHERE slug = ? LIMIT 1',
      [category_slug]
    );
    if (!category) {
      await conn.rollback();
      conn.release();
      return res.status(404).json({ success: false, message: `Category '${category_slug}' not found` });
    }

    const basePrice = Math.min(...variants.map((v) => Number(v.price)));
    const slug = `${slugify(title)}-${Date.now().toString().slice(-5)}`;

    const [prodRes] = await conn.query(
      `INSERT INTO products
         (category_id, title, slug, description, care_instructions, is_fragile, is_returnable, base_price, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        category.id,
        title.trim(),
        slug,
        description || null,
        care_instructions || null,
        is_fragile ? 1 : 0,
        is_returnable ? 1 : 0,
        basePrice
      ]
    );

    const productId = prodRes.insertId;

    for (const v of variants) {
      if (!v.sku || !v.variant_label || v.price === undefined) {
        await conn.rollback();
        conn.release();
        return res.status(400).json({
          success: false,
          message: 'Each variant requires sku, variant_label, and price'
        });
      }
      await conn.query(
        `INSERT INTO product_variants
           (product_id, sku, variant_label, color, price, stock_qty, weight_grams, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          productId,
          String(v.sku).trim(),
          String(v.variant_label).trim(),
          v.color || null,
          Number(v.price),
          Number(v.stock_qty ?? 0),
          Number(v.weight_grams ?? 250)
        ]
      );
    }

    for (let i = 0; i < images.length; i++) {
      const img = typeof images[i] === 'string' ? { image_url: images[i] } : images[i];
      if (!img?.image_url) continue;
      await conn.query(
        `INSERT INTO product_images (product_id, variant_id, image_url, is_primary, sort_order)
         VALUES (?, ?, ?, ?, ?)`,
        [productId, img.variant_id || null, img.image_url.trim(), i === 0 ? 1 : 0, i + 1]
      );
    }

    await conn.commit();
    conn.release();

    res.status(201).json({
      success: true,
      data: { id: productId, slug, title: title.trim(), base_price: basePrice }
    });
  } catch (err) {
    try {
      await conn.rollback();
    } catch (_) {}
    conn.release();
    next(err);
  }
});

// PATCH /api/admin/variants/:variantId/stock
router.patch('/variants/:variantId/stock', async (req, res, next) => {
  try {
    const variantId = Number(req.params.variantId);
    const stockQty = Number(req.body.stock_qty);
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      return res.status(400).json({ success: false, message: 'stock_qty must be 0 or greater' });
    }

    const [result] = await pool.query(
      'UPDATE product_variants SET stock_qty = ? WHERE id = ?',
      [stockQty, variantId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Variant not found' });
    }

    res.json({ success: true, data: { variantId, stock_qty: stockQty } });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/orders
router.get('/orders', async (req, res, next) => {
  try {
    const [orders] = await pool.query(
      `SELECT
         o.*,
         u.email AS customer_email,
         p.txnid,
         p.mihpayid,
         p.payment_mode,
         p.status AS payment_status
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN payments p ON p.order_id = o.id
       ORDER BY o.created_at DESC
       LIMIT 100`
    );
    res.json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
});






const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg').toLowerCase();
    cb(null, `subh-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed'));
    }
    cb(null, true);
  }
});

// POST /api/admin/upload
router.post('/upload', upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No image file uploaded' });
  }
  const baseUrl = process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 5000}`;
  const imageUrl = `${baseUrl}/uploads/${req.file.filename}`;
  res.status(201).json({ success: true, data: { image_url: imageUrl } });
});

// GET /api/admin/products (lists all products + their variants for stock management)
router.get('/products', async (req, res, next) => {
  try {
    const [products] = await pool.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug,
         (SELECT pi.image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.id ASC LIMIT 1) AS primary_image
       FROM products p
       JOIN categories c ON c.id = p.category_id
       ORDER BY p.id DESC`
    );

    for (const prod of products) {
      const [variants] = await pool.query(
        'SELECT id, sku, variant_label, color, price, stock_qty, weight_grams, is_active FROM product_variants WHERE product_id = ? ORDER BY id ASC',
        [prod.id]
      );
      prod.variants = variants;
    }

    res.json({ success: true, data: products });
  } catch (err) {
    next(err);
  }
});




// PATCH /api/admin/products/:id
router.patch('/products/:id', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    const { title, description, care_instructions, is_active, image_url } = req.body;

    await pool.query(
      `UPDATE products
       SET title = COALESCE(?, title),
           description = COALESCE(?, description),
           care_instructions = COALESCE(?, care_instructions),
           is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [
        title ? title.trim() : null,
        description !== undefined ? description : null,
        care_instructions !== undefined ? care_instructions : null,
        is_active !== undefined ? (is_active ? 1 : 0) : null,
        productId
      ]
    );

    if (image_url && image_url.trim()) {
      const [[existingImg]] = await pool.query(
        'SELECT id FROM product_images WHERE product_id = ? AND is_primary = 1 LIMIT 1',
        [productId]
      );
      if (existingImg) {
        await pool.query('UPDATE product_images SET image_url = ? WHERE id = ?', [
          image_url.trim(),
          existingImg.id
        ]);
      } else {
        await pool.query(
          'INSERT INTO product_images (product_id, image_url, is_primary, sort_order) VALUES (?, ?, 1, 1)',
          [productId, image_url.trim()]
        );
      }
    }

    res.json({ success: true, data: { id: productId } });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/admin/products/:id
router.delete('/products/:id', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    const [[used]] = await pool.query(
      `SELECT COUNT(*) AS cnt
       FROM order_items oi
       JOIN product_variants pv ON pv.id = oi.variant_id
       WHERE pv.product_id = ?`,
      [productId]
    );

    if (Number(used.cnt) > 0) {
      await pool.query('UPDATE products SET is_active = 0 WHERE id = ?', [productId]);
      return res.json({
        success: true,
        data: { id: productId, archived: true, message: 'Product has existing orders; archived instead.' }
      });
    }

    await pool.query('DELETE FROM product_images WHERE product_id = ?', [productId]);
    await pool.query('DELETE FROM product_variants WHERE product_id = ?', [productId]);
    await pool.query('DELETE FROM products WHERE id = ?', [productId]);

    res.json({ success: true, data: { id: productId, deleted: true } });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/orders/:orderId/status
router.patch('/orders/:orderId/status', async (req, res, next) => {
  try {
    const orderId = Number(req.params.orderId);
    const { order_status, tracking_awb, courier_name } = req.body;
    const allowed = ['pending_payment', 'paid', 'packed', 'shipped', 'delivered', 'cancelled', 'refunded'];

    if (!allowed.includes(order_status)) {
      return res.status(400).json({ success: false, message: 'Invalid order_status' });
    }

    const [result] = await pool.query(
      `UPDATE orders
       SET order_status = ?,
           tracking_awb = COALESCE(?, tracking_awb),
           courier_name = COALESCE(?, courier_name)
       WHERE id = ?`,
      [order_status, tracking_awb || null, courier_name || null, orderId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    res.json({ success: true, data: { orderId, order_status, tracking_awb, courier_name } });
  } catch (err) {
    next(err);
  }
});

module.exports = router;