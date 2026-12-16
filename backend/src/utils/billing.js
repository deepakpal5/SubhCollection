const pool = require('../config/db');

async function getBillingConfig() {
  try {
    const [rows] = await pool.query('SELECT * FROM billing_config ORDER BY id ASC LIMIT 1');
    const row = rows[0] || {};
    return {
      freeShippingThreshold: Number(row.free_shipping_threshold ?? 999),
      shippingSlabRate: Number(row.shipping_slab_rate ?? 60),
      shippingSlabGrams: Number(row.shipping_slab_grams ?? 500),
      defaultSlabGrams: Number(row.default_slab_grams ?? 250),
      defaultGstRate: Number(row.default_gst_rate ?? 0.05),
      decorGstRate: Number(row.decor_gst_rate ?? 0.12)
    };
  } catch (err) {
    if (err && err.code === 'ER_NO_SUCH_TABLE') {
      return {
        freeShippingThreshold: 999,
        shippingSlabRate: 60,
        shippingSlabGrams: 500,
        defaultSlabGrams: 250,
        defaultGstRate: 0.05,
        decorGstRate: 0.12
      };
    }
    throw err;
  }
}

function getItemGstRate(item, cfg) {
  if (item.gst_rate !== undefined && item.gst_rate !== null) {
    return Number(item.gst_rate);
  }
  const cat = String(item.category_slug || item.category_name || '').toLowerCase();
  if (cat.includes('home') || cat.includes('decor') || cat.includes('brass')) {
    return cfg.decorGstRate;
  }
  return cfg.defaultGstRate;
}

async function computeCartBilling(items = []) {
  const cfg = await getBillingConfig();
  const list = Array.isArray(items) ? items : [];

  let subtotal = 0;
  let gstAmount = 0;
  let totalWeightGrams = 0;

  const enrichedItems = list.map((item) => {
    const qty = Number(item.quantity || 1);
    const unitPrice = Number(item.unit_price ?? item.price ?? 0);
    const lineTotal = Number(item.line_total ?? unitPrice * qty);
    const rate = getItemGstRate(item, cfg);
    const lineGst = Number((lineTotal * rate).toFixed(2));
    const perUnitWeight = Number(item.weight_grams || cfg.defaultSlabGrams);
    const lineWeight = perUnitWeight * qty;

    subtotal += lineTotal;
    gstAmount += lineGst;
    totalWeightGrams += lineWeight;

    return {
      ...item,
      gst_rate: rate,
      gst_percent: Math.round(rate * 100),
      line_gst: lineGst,
      line_total: Number(lineTotal.toFixed(2)),
      line_weight_grams: lineWeight
    };
  });

  subtotal = Number(subtotal.toFixed(2));
  gstAmount = Number(gstAmount.toFixed(2));

  const slabGrams = Math.max(1, cfg.shippingSlabGrams);
  const shippingAmount =
    enrichedItems.length === 0
      ? 0
      : subtotal >= cfg.freeShippingThreshold
      ? 0
      : Number((Math.max(1, Math.ceil(totalWeightGrams / slabGrams)) * cfg.shippingSlabRate).toFixed(2));

  const grandTotal = Number((subtotal + gstAmount + shippingAmount).toFixed(2));
  const remainingForFreeShipping = Number(
    Math.max(0, cfg.freeShippingThreshold - subtotal).toFixed(2)
  );

  return {
    items: enrichedItems,
    subtotal,
    gstAmount,
    totalWeightGrams,
    shippingAmount,
    grandTotal,
    remainingForFreeShipping,
    freeShippingThreshold: cfg.freeShippingThreshold
  };
}

module.exports = { getBillingConfig, computeCartBilling };