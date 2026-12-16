const express = require('express');
const pool = require('../config/db');
const { parseJsonSafe, requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

function normalizeList(rows, userId) {
  const list = parseJsonSafe(rows[0]?.addresses_json, []);
  return Array.isArray(list)
    ? list.map((item, index) => ({
        ...item,
        id: item.id || index + 1,
        user_id: userId,
        is_default: item.is_default ? 1 : 0
      }))
    : [];
}

async function saveAddresses(userId, list) {
  const primary = list.find((a) => Number(a.is_default) === 1) || list[0] || null;
  await pool.query('UPDATE users SET addresses_json = ?, address = ? WHERE id = ?', [
    JSON.stringify(list),
    primary
      ? JSON.stringify({
          full_name: primary.full_name,
          phone: primary.phone,
          line1: primary.line1,
          line2: primary.line2 || '',
          city: primary.city,
          state: primary.state,
          pincode: primary.pincode,
          country: 'India'
        })
      : null,
    userId
  ]);
}

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT addresses_json FROM users WHERE id = ? LIMIT 1', [
      req.user.id
    ]);
    res.json({ success: true, data: normalizeList(rows, req.user.id) });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { full_name, phone, line1, line2, city, state, pincode, is_default } = req.body;
    if (!full_name || !phone || !line1 || !city || !state || !pincode) {
      return res
        .status(400)
        .json({ success: false, message: 'All required address fields must be provided.' });
    }

    const [rows] = await pool.query('SELECT addresses_json FROM users WHERE id = ? LIMIT 1', [
      req.user.id
    ]);
    const currentList = normalizeList(rows, req.user.id);
    const makeDefault = Boolean(is_default) || currentList.length === 0;

    const updatedList = currentList.map((a) => ({
      ...a,
      is_default: makeDefault ? 0 : a.is_default
    }));

    const nextId =
      currentList.reduce((max, item) => Math.max(max, Number(item.id || 0)), 0) + 1;

    const newAddr = {
      id: nextId,
      user_id: req.user.id,
      full_name: String(full_name).trim(),
      phone: String(phone).trim(),
      line1: String(line1).trim(),
      line2: line2 ? String(line2).trim() : '',
      city: String(city).trim(),
      state: String(state).trim(),
      pincode: String(pincode).trim(),
      is_default: makeDefault ? 1 : 0
    };

    updatedList.unshift(newAddr);
    await saveAddresses(req.user.id, updatedList);
    res.status(201).json({ success: true, data: newAddr });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const addrId = Number(req.params.id);
    const [rows] = await pool.query('SELECT addresses_json FROM users WHERE id = ? LIMIT 1', [
      req.user.id
    ]);
    const currentList = normalizeList(rows, req.user.id);
    const target = currentList.find((a) => Number(a.id) === addrId);

    if (!target) {
      return res.status(404).json({ success: false, message: 'Address not found.' });
    }

    const makeDefault =
      req.body.is_default !== undefined ? Boolean(req.body.is_default) : Boolean(target.is_default);

    const updatedList = currentList.map((a) => {
      if (Number(a.id) === addrId) {
        return {
          ...a,
          full_name: String(req.body.full_name ?? a.full_name).trim(),
          phone: String(req.body.phone ?? a.phone).trim(),
          line1: String(req.body.line1 ?? a.line1).trim(),
          line2:
            req.body.line2 !== undefined ? String(req.body.line2 || '').trim() : a.line2 || '',
          city: String(req.body.city ?? a.city).trim(),
          state: String(req.body.state ?? a.state).trim(),
          pincode: String(req.body.pincode ?? a.pincode).trim(),
          is_default: makeDefault ? 1 : 0
        };
      }
      return {
        ...a,
        is_default: makeDefault ? 0 : a.is_default
      };
    });

    await saveAddresses(req.user.id, updatedList);
    const updatedItem = updatedList.find((a) => Number(a.id) === addrId);
    res.json({ success: true, data: updatedItem });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const addrId = Number(req.params.id);
    const [rows] = await pool.query('SELECT addresses_json FROM users WHERE id = ? LIMIT 1', [
      req.user.id
    ]);
    const currentList = normalizeList(rows, req.user.id);
    const filtered = currentList.filter((a) => Number(a.id) !== addrId);

    if (filtered.length === currentList.length) {
      return res.status(404).json({ success: false, message: 'Address not found.' });
    }

    if (filtered.length > 0 && !filtered.some((a) => Number(a.is_default) === 1)) {
      filtered[0].is_default = 1;
    }

    await saveAddresses(req.user.id, filtered);
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

module.exports = router;