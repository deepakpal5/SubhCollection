const express = require('express');
const jwt = require('jsonwebtoken');
const router = express.Router();
const pool = require('../config/db');

function parseJsonSafe(val, fallback) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch (_) {
    return fallback;
  }
}

function normalizeProductRow(row) {
  const rawImages = parseJsonSafe(row.images_json, []);
  const images = Array.isArray(rawImages)
    ? rawImages
        .map((img) => (typeof img === 'string' ? img : img?.image_url || img?.url || ''))
        .filter(Boolean)
    : [];

  const rawVariants = parseJsonSafe(row.variants_json, []);
  const variants = Array.isArray(rawVariants)
    ? rawVariants.map((v, idx) => ({
        id: Number(v.id || row.id * 100 + idx + 1),
        sku: v.sku || row.sku,
        variant_label: v.variant_label || v.label || 'Standard',
        color: v.color || null,
        price: Number(v.price ?? 0),
        sale_price:
          v.sale_price !== null && v.sale_price !== undefined && v.sale_price !== ''
            ? Number(v.sale_price)
            : null,
        stock_qty: Number(v.stock_qty ?? 0),
        weight_grams: Number(v.weight_grams ?? row.weight_grams ?? 250)
      }))
    : [];

  const totalStock = variants.reduce((sum, v) => sum + Number(v.stock_qty || 0), 0);
  const specs = parseJsonSafe(row.specs_json, {});

  return {
    id: row.id,
    category_id: row.category_id,
    category_name: row.category_name,
    category_slug: row.category_slug,
    sku: row.sku,
    title: row.title,
    slug: row.slug,
    short_description: row.short_description,
    description: row.description,
    total_stock: totalStock,
    weight_grams: Number(row.weight_grams || 250),
    primary_image: images[0] || null,
    images,
    variants,
    specs,
    care_instructions: specs?.care_instructions || null,
    is_fragile: Number(row.is_fragile || 0),
    is_featured: Number(row.is_featured || 0),
    is_active: Number(row.is_active || 0),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

// GET /api/products/categories
router.get('/categories', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, slug, parent_id, image_url, sort_order
       FROM categories
       WHERE is_active = 1
       ORDER BY sort_order ASC, id ASC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/products?category=kanha-ji-poshak&q=poshak
router.get('/', async (req, res, next) => {
  try {
    const { category, q } = req.query;
    const params = [];
    let sql = `
      SELECT
        p.id,
        p.category_id,
        p.sku,
        p.title,
        p.slug,
        p.short_description,
        p.description,
        p.weight_grams,
        p.variants_json,
        p.images_json,
        p.specs_json,
        p.is_fragile,
        p.is_featured,
        p.is_active,
        p.created_at,
        p.updated_at,
        c.name AS category_name,
        c.slug AS category_slug
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = 1 AND c.is_active = 1
    `;

    if (category) {
      sql += ` AND c.slug = ?`;
      params.push(category);
    }

    if (q && q.trim()) {
      sql += ` AND (p.title LIKE ? OR p.short_description LIKE ? OR p.description LIKE ? OR p.sku LIKE ?)`;
      const term = `%${q.trim()}%`;
      params.push(term, term, term, term);
    }

    sql += ` ORDER BY p.is_featured DESC, p.created_at DESC, p.id DESC`;

    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows.map(normalizeProductRow) });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:slug
router.get('/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;
    const [[row]] = await pool.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.slug = ? AND p.is_active = 1
       LIMIT 1`,
      [slug]
    );

    if (!row) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    res.json({
      success: true,
      data: normalizeProductRow(row)
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:slug/reviews
router.get('/:slug/reviews', async (req, res, next) => {
  try {
    const [[product]] = await pool.query('SELECT id FROM products WHERE slug = ? LIMIT 1', [
      req.params.slug
    ]);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    try {
      const [reviews] = await pool.query(
        `SELECT r.id, r.rating, r.comment, r.created_at, u.full_name AS reviewer_name
         FROM product_reviews r
         JOIN users u ON u.id = r.user_id
         WHERE r.product_id = ?
         ORDER BY r.created_at DESC`,
        [product.id]
      );
      return res.json({ success: true, data: reviews });
    } catch (err) {
      if (err && err.code === 'ER_NO_SUCH_TABLE') {
        return res.json({ success: true, data: [] });
      }
      throw err;
    }
  } catch (err) {
    next(err);
  }
});

// POST /api/products/:slug/reviews
router.post('/:slug/reviews', async (req, res, next) => {
  try {
    let userId = null;
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      try {
        userId = jwt.verify(authHeader.slice(7).trim(), process.env.JWT_SECRET).id;
      } catch (_) {}
    } else if (process.env.NODE_ENV !== 'production' && req.headers['x-test-user-id']) {
      userId = Number(req.headers['x-test-user-id']);
    }

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please sign in to leave a review' });
    }

    const rating = Number(req.body.rating);
    const comment = String(req.body.comment || '').trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
    }

    const [[product]] = await pool.query('SELECT id FROM products WHERE slug = ? LIMIT 1', [
      req.params.slug
    ]);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    await pool.query(
      `INSERT INTO product_reviews (product_id, user_id, rating, comment)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment), created_at = CURRENT_TIMESTAMP`,
      [product.id, userId, rating, comment || null]
    );

    res.status(201).json({ success: true, data: { saved: true } });
  } catch (err) {
    next(err);
  }
});

module.exports = router;