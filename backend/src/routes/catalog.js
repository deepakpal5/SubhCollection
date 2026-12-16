const express = require('express');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { parseJsonSafe } = require('../middleware/auth');

const router = express.Router();

function buildVariantsForProduct(row) {
  const rawVariants = parseJsonSafe(row.variants_json, []);

  if (Array.isArray(rawVariants) && rawVariants.length > 0) {
    return rawVariants.map((v, idx) => {
      if (typeof v === 'object' && v !== null) {
        return {
          id: Number(v.id || row.id * 100 + idx + 1),
          sku: v.sku || `${row.sku}-V${idx + 1}`,
          variant_label: v.variant_label || v.label || `Option ${idx + 1}`,
          color: v.color || null,
          price: Number(v.mrp_price ?? v.price ?? 0),
          sale_price:
            v.sale_price !== null && v.sale_price !== undefined && v.sale_price !== ''
              ? Number(v.sale_price)
              : null,
          stock_qty: Number(v.stock_qty ?? v.stock ?? 0),
          weight_grams: Number(v.weight_grams ?? row.weight_grams ?? 250)
        };
      }
      return {
        id: Number(row.id) * 100 + idx + 1,
        sku: `${row.sku}-V${idx + 1}`,
        variant_label: String(v),
        color: null,
        price: 0,
        sale_price: null,
        stock_qty: 0,
        weight_grams: Number(row.weight_grams ?? 250)
      };
    });
  }

  return [];
}

function formatProductForShop(row) {
  const rawImages = parseJsonSafe(row.images_json, []);
  const images = Array.isArray(rawImages)
    ? rawImages
        .map((img) => (typeof img === 'string' ? img : img?.image_url || img?.url || ''))
        .filter(Boolean)
    : [];

  const specs = parseJsonSafe(row.specs_json, {});
  const variants = buildVariantsForProduct(row);
  const totalStock = variants.reduce((sum, v) => sum + Number(v.stock_qty || 0), 0);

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
    weight_grams: Number(row.weight_grams || 250),
    primary_image: images[0] || null,
    images,
    variants,
    variants_json: variants,
    total_stock: totalStock,
    specs,
    care_instructions: specs.care_instructions || specs.care || null,
    is_fragile: Number(row.is_fragile || 0),
    is_featured: Number(row.is_featured || 0),
    is_active: Number(row.is_active || 0),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

async function handleCategories(req, res, next) {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, slug, description, image_url FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
}

router.get('/categories', handleCategories);
router.get('/products/categories', handleCategories);

router.get('/products', async (req, res, next) => {
  try {
    const categoryParam = String(req.query.category || req.query.category_id || '').trim();
    const searchParam = String(req.query.q || req.query.search || '').trim();

    let sql = `
      SELECT p.*, c.name AS category_name, c.slug AS category_slug
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = 1
    `;
    const params = [];

    if (categoryParam) {
      if (/^\d+$/.test(categoryParam)) {
        sql += ' AND p.category_id = ?';
        params.push(Number(categoryParam));
      } else {
        sql += ' AND c.slug = ?';
        params.push(categoryParam);
      }
    }

    if (searchParam) {
      sql +=
        ' AND (p.title LIKE ? OR p.short_description LIKE ? OR p.description LIKE ? OR p.sku LIKE ?)';
      const term = `%${searchParam}%`;
      params.push(term, term, term, term);
    }

    sql += ' ORDER BY p.is_featured DESC, p.id DESC';

    const [rows] = await pool.query(sql, params);
    res.json({ success: true, data: rows.map(formatProductForShop) });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:slugOrId/reviews', async (req, res, next) => {
  try {
    const param = String(req.params.slugOrId || '').trim();
    const isNumeric = /^\d+$/.test(param);

    const [products] = await pool.query(
      `SELECT id FROM products WHERE ${isNumeric ? 'id = ?' : 'slug = ?'} LIMIT 1`,
      [isNumeric ? Number(param) : param]
    );

    if (products.length === 0) {
      return res.json({ success: true, data: [] });
    }

    try {
      const [reviews] = await pool.query(
        `SELECT r.id, r.rating, r.comment, r.created_at, u.full_name AS reviewer_name
         FROM product_reviews r
         JOIN users u ON u.id = r.user_id
         WHERE r.product_id = ?
         ORDER BY r.created_at DESC`,
        [products[0].id]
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

router.post('/products/:slugOrId/reviews', async (req, res, next) => {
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
      return res.status(401).json({ success: false, message: 'Please sign in to leave a review.' });
    }

    const rating = Number(req.body.rating);
    const comment = String(req.body.comment || '').trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5.' });
    }

    const param = String(req.params.slugOrId || '').trim();
    const isNumeric = /^\d+$/.test(param);

    const [products] = await pool.query(
      `SELECT id FROM products WHERE ${isNumeric ? 'id = ?' : 'slug = ?'} LIMIT 1`,
      [isNumeric ? Number(param) : param]
    );

    if (products.length === 0) {
      return res.status(404).json({ success: false, message: 'Product not found.' });
    }

    await pool.query(
      `INSERT INTO product_reviews (product_id, user_id, rating, comment)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment), created_at = CURRENT_TIMESTAMP`,
      [products[0].id, userId, rating, comment || null]
    );

    res.status(201).json({ success: true, data: { saved: true } });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:slugOrId', async (req, res, next) => {
  try {
    const param = String(req.params.slugOrId || '').trim();
    const isNumeric = /^\d+$/.test(param);

    const [rows] = await pool.query(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.is_active = 1 AND ${isNumeric ? 'p.id = ?' : 'p.slug = ?'}
       LIMIT 1`,
      [isNumeric ? Number(param) : param]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Product not found.' });
    }

    res.json({ success: true, data: formatProductForShop(rows[0]) });
  } catch (err) {
    next(err);
  }
});

router.post('/contact', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim();
    const mobile = String(req.body.mobile || req.body.phone || '').trim() || null;
    const orderNumber =
      String(req.body.order_number || req.body.orderNumber || '').trim() || null;
    const subject = String(req.body.subject || req.body.topic || 'General Inquiry').trim();
    const message = String(req.body.message || '').trim();

    if (!name || !email || !message) {
      return res
        .status(400)
        .json({ success: false, message: 'Name, email, and message are required.' });
    }

    const [result] = await pool.query(
      `INSERT INTO contact_inquiries (name, email, mobile, order_number, subject, message, status)
       VALUES (?, ?, ?, ?, ?, ?, 'NEW')`,
      [name, email, mobile, orderNumber, subject, message]
    );

    res.status(201).json({
      success: true,
      message: 'Your inquiry has been submitted.',
      data: { id: result.insertId }
    });
  } catch (err) {
    next(err);
  }
});

router.buildVariantsForProduct = buildVariantsForProduct;
module.exports = router;