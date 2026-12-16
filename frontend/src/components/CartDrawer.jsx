import { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../api';
import { buildCustomerHeaders } from '../storage';

export default function CartDrawer({
  isOpen,
  onClose,
  cart,
  testUserId,
  onUpdateQty,
  onProceedCheckout,
  isLoggedIn = false,
  onOpenLogin
}) {
  const [billingExpanded, setBillingExpanded] = useState(true);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [billing, setBilling] = useState(null);
  const [loadingBilling, setLoadingBilling] = useState(false);

  const items = cart?.items || [];
  const fetchServerBilling = useCallback(async () => {
    if (!items.length) {
      setBilling({
        subtotal: 0,
        gstAmount: 0,
        totalWeightGrams: 0,
        shippingAmount: 0,
        grandTotal: 0,
        remainingForFreeShipping: 0
      });
      return;
    }
    setLoadingBilling(true);
    try {
      const headers = buildCustomerHeaders(testUserId);
      let res;
      try {
        res = await apiRequest('/billing/summary', {
          method: 'POST',
          headers,
          body: JSON.stringify({ items })
        });
      } catch (_) {
        res = await apiRequest('/billing/summary', { headers });
      }
      const data = res?.data || res;
      if (data && (Number(data.subtotal) > 0 || Number(data.grandTotal) > 0 || !items.length)) {
        setBilling(data);
      } else if (cart?.billing) {
        setBilling(cart.billing);
      } else {
        setBilling(data);
      }
    } catch (_) {
      setBilling(cart?.billing || null);
    } finally {
      setLoadingBilling(false);
    }
  }, [items, testUserId, cart?.billing]);

  useEffect(() => {
    if (isOpen) {
      fetchServerBilling();
    }
  }, [isOpen, fetchServerBilling]);

  if (!isOpen) return null;
  const subtotal = Number(billing?.subtotal ?? cart?.subtotal ?? 0);
  const gstAmount = Number(billing?.gstAmount ?? 0);
  const totalWeightGrams = Number(billing?.totalWeightGrams ?? 0);
  const shippingAmount = Number(billing?.shippingAmount ?? 0);
  const grandTotal = Number(billing?.grandTotal ?? subtotal);
  const remainingForFreeShipping = Number(billing?.remainingForFreeShipping ?? 0);

  function handleCheckoutClick() {
    if (!isLoggedIn) {
      setShowLoginPrompt(true);
      return;
    }
    setShowLoginPrompt(false);
    if (onProceedCheckout) {
      onProceedCheckout(billing);
    }
  }

  function handleContinueToLogin() {
    setShowLoginPrompt(false);
    if (onClose) onClose();
    if (onOpenLogin) {
      onOpenLogin({ redirectTo: 'checkout' });
    }
  }

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="cart-drawer official-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head official-drawer-head">
          <div>
            <span className="drawer-eyebrow">Subh Collection · Order Summary</span>
            <h3>Shopping Bag ({cart.total_items || 0})</h3>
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

            <div
              className={`cart-items-list ${!billingExpanded ? 'cart-items-expanded' : ''}`}
            >
              {items.map((item) => {
                const ratePct =
                  item.gst_percent !== undefined ? `${item.gst_percent}%` : 'DB Rate';
                return (
                  <div key={item.variant_id} className="cart-row official-cart-row">
                    <div className="cart-item-main">
                      <strong>{item.product_title}</strong>
                      <div className="sub-meta">
                        {item.variant_label} · ₹{Number(item.unit_price).toFixed(0)} each ·{' '}
                        <span>GST {ratePct}</span>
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

            <div className="drawer-foot official-billing-box">
              <button
                type="button"
                className="billing-toggle-btn"
                onClick={() => setBillingExpanded((prev) => !prev)}
                aria-expanded={billingExpanded}
              >
                <span className="billing-title">Billing Details</span>
                <span className="billing-toggle-meta">
                  <span>{loadingBilling ? '...' : `₹${grandTotal.toFixed(2)}`}</span>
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
                    <span>GST (CGST + SGST)</span>
                    <span>₹{gstAmount.toFixed(2)}</span>
                  </div>

                  <div className="billing-row">
                    <span>
                      Shipping <small className="sub-meta">({totalWeightGrams}g)</small>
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
                <strong>{loadingBilling ? '...' : `₹${grandTotal.toFixed(2)}`}</strong>
              </div>

              <button
                type="button"
                className="primary-btn full checkout-cta"
                disabled={loadingBilling}
                onClick={handleCheckoutClick}
              >
                Proceed to Checkout · ₹{grandTotal.toFixed(0)}
              </button>
            </div>
          </>
        )}

        {showLoginPrompt && (
          <div className="modal-backdrop" onClick={() => setShowLoginPrompt(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="close-x"
                onClick={() => setShowLoginPrompt(false)}
                aria-label="Close login prompt"
              >
                ×
              </button>
              <span className="cat-label">Sign In Required</span>
              <h2>Sign in to continue checkout</h2>
              <p className="desc">
                Your shopping bag items are saved. Please sign in to your Subh Collection account
                to confirm your delivery address and proceed to payment.
              </p>
              <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => setShowLoginPrompt(false)}
                >
                  Stay in Bag
                </button>
                <button
                  type="button"
                  className="primary-btn full"
                  onClick={handleContinueToLogin}
                >
                  Continue to Login
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}