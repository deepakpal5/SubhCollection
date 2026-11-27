import { useState } from 'react';

const FREE_SHIPPING_THRESHOLD = 999;
const SHIPPING_SLAB_RATE = 60;
const SHIPPING_SLAB_GRAMS = 500;
const DEFAULT_SLAB_GRAMS = 250;

function getGstRateForItem(item) {
  const cat = String(item.category_slug || item.category_name || '').toLowerCase();
  if (cat.includes('home') || cat.includes('decor') || cat.includes('brass')) {
    return 0.12; // 12% GST for home decoration / brassware
  }
  return 0.05; // 5% GST for apparel (Kanha poshak & kids dresses)
}

export default function CartDrawer({
  isOpen,
  onClose,
  cart,
  onUpdateQty,
  onProceedCheckout
}) {
  const [billingExpanded, setBillingExpanded] = useState(true);

  if (!isOpen) return null;

  const items = cart?.items || [];
  const subtotal = Number(cart?.subtotal || 0);

  const gstAmount = items.reduce((sum, item) => {
    const lineTotal = Number(
      item.line_total || Number(item.unit_price || 0) * Number(item.quantity || 1)
    );
    return sum + lineTotal * getGstRateForItem(item);
  }, 0);

  const totalWeightGrams = items.reduce((sum, item) => {
    const perUnitWeight = Number(item.weight_grams || DEFAULT_SLAB_GRAMS);
    return sum + perUnitWeight * Number(item.quantity || 1);
  }, 0);

  const shippingAmount =
    items.length === 0
      ? 0
      : subtotal >= FREE_SHIPPING_THRESHOLD
      ? 0
      : Math.max(1, Math.ceil(totalWeightGrams / SHIPPING_SLAB_GRAMS)) * SHIPPING_SLAB_RATE;

  const grandTotal = subtotal + gstAmount + shippingAmount;
  const remainingForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="cart-drawer official-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head official-drawer-head">
          <div>
            <span className="drawer-eyebrow">Subh Collection · Order Summary</span>
            <h3>Shopping Bag ({cart.totalQty || 0})</h3>
          </div>
          <button type="button" className="close-x" onClick={onClose} aria-label="Close cart">
            ×
          </button>
        </div>

        {items.length === 0 ? (
          <div className="empty-cart-box">
            <p className="status-text">Your shopping bag is currently empty.</p>
            <button type="button" className="primary-btn" onClick={onClose}>
              Explore Collections
            </button>
          </div>
        ) : (
          <>
            {remainingForFreeShipping > 0 ? (
              <div className="free-ship-banner">
                Add <strong>₹{remainingForFreeShipping.toFixed(0)}</strong> more for{' '}
                <strong>FREE shipping</strong>
              </div>
            ) : (
              <div className="free-ship-banner unlocked">
                ✓ <strong>Free Shipping</strong> unlocked on this bag
              </div>
            )}

            {/* Expands taller when billing is folded up */}
            <div
              className={`cart-items-list ${!billingExpanded ? 'cart-items-expanded' : ''}`}
            >
              {items.map((item) => {
                const ratePct = Math.round(getGstRateForItem(item) * 100);
                return (
                  <div key={item.variant_id} className="cart-row official-cart-row">
                    <div className="cart-item-main">
                      <strong>{item.product_title}</strong>
                      <div className="sub-meta">
                        {item.variant_label} · ₹{Number(item.unit_price).toFixed(0)} each ·{' '}
                        <span>GST {ratePct}%</span>
                      </div>
                      <div className="qty-controls">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.variant_id, Number(item.quantity) - 1)}
                        >
                          −
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          type="button"
                          disabled={Number(item.quantity) >= Number(item.stock_qty)}
                          onClick={() => onUpdateQty(item.variant_id, Number(item.quantity) + 1)}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          className="remove-link"
                          onClick={() => onUpdateQty(item.variant_id, 0)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                    <div className="line-amt">₹{Number(item.line_total).toFixed(2)}</div>
                  </div>
                );
              })}
            </div>

            {/* Foldable Billing & Tax Statement */}
            <div className="drawer-foot official-billing-box">
              <button
                type="button"
                className="billing-toggle-btn"
                onClick={() => setBillingExpanded((prev) => !prev)}
                aria-expanded={billingExpanded}
              >
                <span className="billing-title">Billing Details</span>
                <span className="billing-toggle-meta">
                  <span>₹{grandTotal.toFixed(2)}</span>
                  <span className={`fold-chevron ${billingExpanded ? 'open' : ''}`}>▾</span>
                </span>
              </button>

              {billingExpanded && (
                <div className="billing-breakdown-body">
                  <div className="billing-row">
                    <span>Item Subtotal</span>
                    <span>₹{subtotal.toFixed(2)}</span>
                  </div>

                  <div className="billing-row">
                    <span>Estimated GST (CGST + SGST)</span>
                    <span>₹{gstAmount.toFixed(2)}</span>
                  </div>

                  <div className="billing-row">
                    <span>
                      Shipping{' '}
                      <small className="sub-meta">({totalWeightGrams}g est.)</small>
                    </span>
                    <span className={shippingAmount === 0 ? 'free-text' : ''}>
                      {shippingAmount === 0 ? 'FREE' : `₹${shippingAmount.toFixed(2)}`}
                    </span>
                  </div>

                  <div className="billing-divider" />
                </div>
              )}

              <div className="billing-total-row">
                <span>Total Payable</span>
                <strong>₹{grandTotal.toFixed(2)}</strong>
              </div>

              <button
                type="button"
                className="primary-btn full checkout-cta"
                onClick={onProceedCheckout}
              >
                Proceed to Checkout · ₹{grandTotal.toFixed(0)}
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}