import { useEffect, useState, useCallback } from 'react';
import { apiRequest } from '../api';
import { buildCustomerHeaders } from '../storage';
import DummyPaymentModal from '../components/DummyPaymentModal';

const FREE_SHIPPING_THRESHOLD = 999;
const SHIPPING_SLAB_RATE = 60;
const SHIPPING_SLAB_GRAMS = 500;
const DEFAULT_SLAB_GRAMS = 250;

function getGstRateForItem(item) {
  const cat = String(item.category_slug || item.category_name || '').toLowerCase();
  if (cat.includes('home') || cat.includes('decor') || cat.includes('brass')) {
    return 0.12;
  }
  return 0.05;
}

function formatFullAddress(addr) {
  return `${addr.line1}${addr.line2 ? ', ' + addr.line2 : ''}, ${addr.city}, ${addr.state} - ${addr.pincode}`;
}

export default function CheckoutPage({
  cart,
  testUserId,
  currentUser,
  onBackToShop,
  onCartUpdated,
  onOrderCompleted
}) {
  const [profile, setProfile] = useState(currentUser || null);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [useNewAddress, setUseNewAddress] = useState(false);
  const [saveNewAddressToBook, setSaveNewAddressToBook] = useState(true);

  const [loadingDetails, setLoadingDetails] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingPayment, setPendingPayment] = useState(null);

  const [contact, setContact] = useState({
    full_name: currentUser?.full_name || '',
    phone: currentUser?.phone || '',
    email: currentUser?.email || ''
  });

  const [newAddr, setNewAddr] = useState({
    full_name: currentUser?.full_name || '',
    phone: currentUser?.phone || '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: ''
  });

  const loadCustomerCheckoutData = useCallback(async () => {
    setLoadingDetails(true);
    setErrorMsg('');
    try {
      const headers = buildCustomerHeaders(testUserId);
      const [meRes, addrRes] = await Promise.allSettled([
        apiRequest('/auth/me', { headers }),
        apiRequest('/addresses', { headers })
      ]);

      const fetchedUser = meRes.status === 'fulfilled' ? meRes.value : currentUser;
      if (fetchedUser) {
        setProfile(fetchedUser);
        setContact({
          full_name: fetchedUser.full_name || '',
          phone: fetchedUser.phone || '',
          email: fetchedUser.email || ''
        });
        setNewAddr((prev) => ({
          ...prev,
          full_name: prev.full_name || fetchedUser.full_name || '',
          phone: prev.phone || fetchedUser.phone || ''
        }));
      }

      const list = addrRes.status === 'fulfilled' && Array.isArray(addrRes.value) ? addrRes.value : [];
      setSavedAddresses(list);

      if (list.length > 0) {
        const defaultAddr = list.find((a) => Number(a.is_default) === 1) || list[0];
        setSelectedAddressId(defaultAddr.id);
        setUseNewAddress(false);
      } else {
        setUseNewAddress(true);
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoadingDetails(false);
    }
  }, [testUserId, currentUser]);

  useEffect(() => {
    loadCustomerCheckoutData();
  }, [loadCustomerCheckoutData]);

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

  async function handlePlaceOrder(e) {
    e.preventDefault();
    setErrorMsg('');

    if (items.length === 0) {
      setErrorMsg('Your cart is empty. Add items before checking out.');
      return;
    }

    let shippingPayload = null;

    if (!useNewAddress && savedAddresses.length > 0) {
      const chosen = savedAddresses.find((a) => Number(a.id) === Number(selectedAddressId));
      if (!chosen) {
        setErrorMsg('Please select a delivery address.');
        return;
      }
      shippingPayload = {
        shipping_name: chosen.full_name || contact.full_name,
        shipping_phone: chosen.phone || contact.phone,
        shipping_address: formatFullAddress(chosen),
        customer_email: contact.email
      };
    } else {
      if (
        !newAddr.full_name ||
        !newAddr.phone ||
        !newAddr.line1 ||
        !newAddr.city ||
        !newAddr.state ||
        !newAddr.pincode
      ) {
        setErrorMsg('Please complete all required delivery address fields.');
        return;
      }
      shippingPayload = {
        shipping_name: newAddr.full_name.trim(),
        shipping_phone: newAddr.phone.trim(),
        shipping_address: formatFullAddress(newAddr),
        customer_email: contact.email.trim()
      };
    }

    setSubmitting(true);
    try {
      const headers = buildCustomerHeaders(testUserId);

      if (useNewAddress && saveNewAddressToBook) {
        try {
          await apiRequest('/addresses', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              ...newAddr,
              is_default: savedAddresses.length === 0
            })
          });
        } catch (_) {
          // Non-blocking if guest/unauthenticated
        }
      }

      const result = await apiRequest('/checkout', {
        method: 'POST',
        headers,
        body: JSON.stringify(shippingPayload)
      });

      onCartUpdated({ items: [], totalQty: 0, subtotal: 0 }, { openDrawer: false });
      setPendingPayment({
        ...result,
        subtotal: result.subtotal ?? subtotal,
        shippingAmount: result.shippingAmount ?? shippingAmount,
        totalAmount: result.totalAmount ?? grandTotal
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="catalog-main">
      <div
        className="breadcrumb-bar"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
      >
        <button type="button" className="ghost-btn" onClick={onBackToShop}>
          ← Continue Shopping
        </button>
        <span className="sub-meta">Secure Checkout · Subh Collection</span>
      </div>

      {errorMsg && (
        <div className="error-box" style={{ marginBottom: '16px' }}>
          {errorMsg}
        </div>
      )}

      {items.length === 0 && !pendingPayment ? (
        <div className="profile-panel-card" style={{ textAlign: 'center', padding: '40px 20px' }}>
          <h2>Your Checkout Bag is Empty</h2>
          <p className="sub-meta" style={{ marginBottom: '16px' }}>
            Add Kanha poshak, kids ethnic wear, or home decor items to place an order.
          </p>
          <button type="button" className="primary-btn" onClick={onBackToShop}>
            Browse Collections
          </button>
        </div>
      ) : (
        <form onSubmit={handlePlaceOrder} className="checkout-page-grid">
          {/* LEFT COLUMN */}
          <div className="checkout-left-col">
            {/* Step 1: Read-only Account & Receipt Details from DB */}
            <section className="checkout-step-card">
              <div className="step-head">
                <span className="step-num">1</span>
                <div>
                  <h3>Account & Receipt Details</h3>
                  <p className="sub-meta">Fetched from your profile record</p>
                </div>
              </div>

              {loadingDetails ? (
                <p className="status-text">Loading your saved profile...</p>
              ) : (
                <div className="form-grid-3">
                  <label>
                    Account Name
                    <input type="text" disabled value={contact.full_name} />
                  </label>
                  <label>
                    Mobile Number
                    <input type="tel" disabled value={contact.phone} />
                  </label>
                  <label>
                    Receipt Email
                    <input type="email" disabled value={contact.email} />
                  </label>
                </div>
              )}
            </section>

            {/* Step 2: Default Saved Address Pre-Selected + Add New Address Option */}
            <section className="checkout-step-card">
              <div className="step-head" style={{ justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span className="step-num">2</span>
                  <div>
                    <h3>Delivery Address</h3>
                    <p className="sub-meta">
                      {!useNewAddress && savedAddresses.length > 0
                        ? 'Default saved address pre-selected for delivery'
                        : 'Enter a new delivery address'}
                    </p>
                  </div>
                </div>

                {savedAddresses.length > 0 && (
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => setUseNewAddress((prev) => !prev)}
                  >
                    {useNewAddress ? '← Back to Saved Addresses' : '+ Add New Address'}
                  </button>
                )}
              </div>

              {!useNewAddress && savedAddresses.length > 0 ? (
                <div className="checkout-addr-grid">
                  {savedAddresses.map((addr) => {
                    const isSelected = Number(selectedAddressId) === Number(addr.id);
                    return (
                      <div
                        key={addr.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedAddressId(addr.id)}
                        onKeyDown={(e) => e.key === 'Enter' && setSelectedAddressId(addr.id)}
                        className={`checkout-addr-card ${isSelected ? 'selected' : ''}`}
                      >
                        <div className="checkout-addr-top">
                          <label className="radio-label">
                            <input
                              type="radio"
                              name="delivery_address"
                              checked={isSelected}
                              onChange={() => setSelectedAddressId(addr.id)}
                            />
                            <strong>{addr.full_name}</strong>
                            {Number(addr.is_default) === 1 && (
                              <span className="default-badge">DEFAULT</span>
                            )}
                          </label>
                          <span className="sub-meta">{addr.phone}</span>
                        </div>

                        <p className="address-text">
                          {addr.line1}
                          {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} -{' '}
                          <strong>{addr.pincode}</strong>
                        </p>

                        {isSelected && (
                          <div className="deliver-here-tag">✓ Selected Delivery Address</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="address-form-box" style={{ marginBottom: 0 }}>
                  <div className="form-grid-2">
                    <label>
                      Recipient Full Name
                      <input
                        type="text"
                        required={useNewAddress}
                        value={newAddr.full_name}
                        onChange={(e) => setNewAddr({ ...newAddr, full_name: e.target.value })}
                      />
                    </label>
                    <label>
                      Recipient Mobile Number
                      <input
                        type="tel"
                        required={useNewAddress}
                        value={newAddr.phone}
                        onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })}
                      />
                    </label>
                  </div>

                  <div className="form-grid-2">
                    <label>
                      House / Building / Street
                      <input
                        type="text"
                        required={useNewAddress}
                        value={newAddr.line1}
                        onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
                      />
                    </label>
                    <label>
                      Landmark / Area (Optional)
                      <input
                        type="text"
                        value={newAddr.line2}
                        onChange={(e) => setNewAddr({ ...newAddr, line2: e.target.value })}
                      />
                    </label>
                  </div>

                  <div className="form-grid-3">
                    <label>
                      City / District
                      <input
                        type="text"
                        required={useNewAddress}
                        value={newAddr.city}
                        onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                      />
                    </label>
                    <label>
                      State
                      <input
                        type="text"
                        required={useNewAddress}
                        value={newAddr.state}
                        onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                      />
                    </label>
                    <label>
                      PIN Code
                      <input
                        type="text"
                        maxLength="6"
                        required={useNewAddress}
                        value={newAddr.pincode}
                        onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value })}
                      />
                    </label>
                  </div>

                  {profile && (
                    <label className="checkbox-inline">
                      <input
                        type="checkbox"
                        checked={saveNewAddressToBook}
                        onChange={(e) => setSaveNewAddressToBook(e.target.checked)}
                      />
                      Save this address to My Profile for future orders
                    </label>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* RIGHT COLUMN: Order Summary & Tax Breakdown */}
          <aside className="checkout-summary-card">
            <span className="drawer-eyebrow">Price Details</span>
            <h3>Order Summary ({cart.totalQty || items.length} items)</h3>

            <div className="checkout-mini-items">
              {items.map((item) => (
                <div key={item.variant_id} className="order-line-item">
                  <span>
                    {item.product_title}{' '}
                    <small className="sub-meta">({item.variant_label})</small> × {item.quantity}
                  </span>
                  <strong>₹{Number(item.line_total).toFixed(2)}</strong>
                </div>
              ))}
            </div>

            <div className="billing-divider" />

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
                Delivery Charges <small className="sub-meta">({totalWeightGrams}g)</small>
              </span>
              <span className={shippingAmount === 0 ? 'free-text' : ''}>
                {shippingAmount === 0 ? 'FREE' : `₹${shippingAmount.toFixed(2)}`}
              </span>
            </div>

            <div className="billing-divider" />

            <div className="billing-total-row">
              <span>Amount Payable</span>
              <strong>₹{grandTotal.toFixed(2)}</strong>
            </div>

            <button
              type="submit"
              className="primary-btn full checkout-cta"
              disabled={submitting || loadingDetails}
            >
              {submitting
                ? 'Locking Stock & Creating Order...'
                : `Proceed to Pay · ₹${grandTotal.toFixed(2)}`}
            </button>

            <p className="shipping-hint" style={{ marginTop: '10px', textAlign: 'center' }}>
              Safe & atomic inventory lock · Instant order tracking
            </p>
          </aside>
        </form>
      )}

      <DummyPaymentModal
        pendingPayment={pendingPayment}
        onClose={() => {
          setPendingPayment(null);
          onBackToShop();
        }}
        onVerified={(verified) => {
          setPendingPayment(null);
          if (onOrderCompleted) onOrderCompleted(verified);
        }}
      />
    </main>
  );
}