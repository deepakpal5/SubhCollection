import { useEffect, useState, useCallback, useRef } from 'react';
import { apiRequest } from '../api';
import { buildCustomerHeaders } from '../storage';

function formatFullAddress(addr) {
  return `${addr.line1}${addr.line2 ? ', ' + addr.line2 : ''}, ${addr.city}, ${addr.state} - ${addr.pincode}`;
}

function parseAddressStringToFields(addrStr, fallbackName = '', fallbackPhone = '') {
  if (!addrStr || typeof addrStr !== 'string') return null;
  const parts = addrStr
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 3) return null;

  const line1 = parts[0] || '';
  const line2 = parts.length >= 4 ? parts[1] : '';
  const city = parts.length >= 4 ? parts[2] : parts[1] || '';
  const statePinPart = parts[parts.length - 1] || '';
  const pinMatch = statePinPart.match(/(\d{6})/);
  const pincode = pinMatch ? pinMatch[1] : '';
  const state = statePinPart.replace(/-?\s*\d{6}/, '').trim() || 'Uttar Pradesh';

  return {
    full_name: fallbackName,
    phone: fallbackPhone,
    line1,
    line2,
    city,
    state,
    pincode
  };
}

function submitPayUForm(action, params) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = action;
  form.style.display = 'none';

  Object.entries(params || {}).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = k;
    input.value = String(v);
    form.appendChild(input);
  });

  document.body.appendChild(form);
  form.submit();
}

export default function CheckoutPage({
  cart,
  testUserId,
  currentUser,
  onBackToShop,
  onCartUpdated
}) {
  const [loadingDetails, setLoadingDetails] = useState(true);
  const [loadingBilling, setLoadingBilling] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [billing, setBilling] = useState(null);
  const [pendingOrder, setPendingOrder] = useState(null);

  const [savedPrimaryAddr, setSavedPrimaryAddr] = useState(null);
  const [addressSourceLabel, setAddressSourceLabel] = useState('Default Delivery Address');
  const [defaultAddressId, setDefaultAddressId] = useState(null);
  const [useAnotherAddress, setUseAnotherAddress] = useState(false);

  const unlockTimerRef = useRef(null);

  const [contact, setContact] = useState({
    full_name: currentUser?.full_name || currentUser?.name || '',
    phone: currentUser?.phone || currentUser?.mobile || '',
    email: currentUser?.email || ''
  });

  const [newDeliveryAddr, setNewDeliveryAddr] = useState({
    full_name: currentUser?.full_name || currentUser?.name || '',
    phone: currentUser?.phone || currentUser?.mobile || '',
    line1: '',
    line2: '',
    city: '',
    state: 'Uttar Pradesh',
    pincode: ''
  });

  const items = cart?.items || [];

  const cartItemsKey = items
    .map((i) => `${i.variant_id}:${i.quantity}:${i.line_total ?? i.unit_price}`)
    .join('|');

  const clearUnlockTimer = useCallback(() => {
    if (unlockTimerRef.current) {
      window.clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    setSubmitting(false);
    function handlePageShow() {
      clearUnlockTimer();
      setSubmitting(false);
    }
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      clearUnlockTimer();
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [clearUnlockTimer]);

  const loadServerBilling = useCallback(async () => {
    if (!items.length) {
      setBilling({
        subtotal: 0,
        gstAmount: 0,
        totalWeightGrams: 0,
        shippingAmount: 0,
        grandTotal: 0
      });
      setLoadingBilling(false);
      return;
    }

    setLoadingBilling((prev) => (billing ? false : true));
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
      const nextBilling = res?.data || res;
      if (nextBilling) {
        setBilling((prev) => {
          const prevStr = JSON.stringify(prev);
          const nextStr = JSON.stringify(nextBilling);
          return prevStr === nextStr ? prev : nextBilling;
        });
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoadingBilling(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartItemsKey, testUserId]);

  const loadCheckoutAddress = useCallback(async () => {
    setLoadingDetails(true);
    setErrorMsg('');
    try {
      const headers = buildCustomerHeaders(testUserId);
      const [meRes, addrRes, ordersRes] = await Promise.allSettled([
        apiRequest('/auth/me', { headers }),
        apiRequest('/addresses', { headers }),
        apiRequest('/orders/my', { headers })
      ]);

      const fetchedUser = meRes.status === 'fulfilled' ? meRes.value : currentUser;
      const resolvedName = fetchedUser?.full_name || fetchedUser?.name || '';
      const resolvedPhone = fetchedUser?.phone || fetchedUser?.mobile || '';
      const resolvedEmail = fetchedUser?.email || '';

      if (fetchedUser) {
        setContact({
          full_name: resolvedName,
          phone: resolvedPhone,
          email: resolvedEmail
        });
        setNewDeliveryAddr((prev) => ({
          ...prev,
          full_name: prev.full_name || resolvedName,
          phone: prev.phone || resolvedPhone
        }));
      }

      const addrList =
        addrRes.status === 'fulfilled' && Array.isArray(addrRes.value) ? addrRes.value : [];
      const defaultSavedAddr =
        addrList.find((a) => Number(a.is_default) === 1) || addrList[0] || null;

      if (defaultSavedAddr?.id) {
        setDefaultAddressId(defaultSavedAddr.id);
      }

      const fallbackDefault =
        defaultSavedAddr && defaultSavedAddr.line1
          ? {
              full_name: defaultSavedAddr.full_name || resolvedName,
              phone: defaultSavedAddr.phone || resolvedPhone,
              line1: defaultSavedAddr.line1 || '',
              line2: defaultSavedAddr.line2 || '',
              city: defaultSavedAddr.city || '',
              state: defaultSavedAddr.state || 'Uttar Pradesh',
              pincode: defaultSavedAddr.pincode || ''
            }
          : fetchedUser?.address &&
              typeof fetchedUser.address === 'object' &&
              fetchedUser.address.line1
            ? {
                full_name: fetchedUser.address.full_name || resolvedName,
                phone: fetchedUser.address.phone || resolvedPhone,
                line1: fetchedUser.address.line1 || '',
                line2: fetchedUser.address.line2 || '',
                city: fetchedUser.address.city || '',
                state: fetchedUser.address.state || 'Uttar Pradesh',
                pincode: fetchedUser.address.pincode || ''
              }
            : null;

      const ordersList =
        ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value) ? ordersRes.value : [];
      const latestOrder = ordersList[0] || null;

      if (latestOrder) {
        const lastObj =
          latestOrder.shipping_address_obj &&
          typeof latestOrder.shipping_address_obj === 'object' &&
          latestOrder.shipping_address_obj.line1
            ? latestOrder.shipping_address_obj
            : parseAddressStringToFields(
                latestOrder.shipping_address,
                latestOrder.shipping_name || resolvedName,
                latestOrder.shipping_phone || resolvedPhone
              );

        if (lastObj && lastObj.line1) {
          setSavedPrimaryAddr({
            full_name: lastObj.full_name || latestOrder.shipping_name || resolvedName,
            phone: lastObj.phone || latestOrder.shipping_phone || resolvedPhone,
            line1: lastObj.line1 || '',
            line2: lastObj.line2 || '',
            city: lastObj.city || '',
            state: lastObj.state || 'Uttar Pradesh',
            pincode: lastObj.pincode || ''
          });
          setAddressSourceLabel('Last Delivery Address');
          setUseAnotherAddress(false);
          return;
        }
      }

      if (fallbackDefault && fallbackDefault.line1) {
        setSavedPrimaryAddr(fallbackDefault);
        setAddressSourceLabel('Default Delivery Address');
        setUseAnotherAddress(false);
      } else {
        setSavedPrimaryAddr(null);
        setUseAnotherAddress(true);
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoadingDetails(false);
    }
  }, [testUserId, currentUser]);

  useEffect(() => {
    loadCheckoutAddress();
  }, [loadCheckoutAddress]);

  useEffect(() => {
    loadServerBilling();
  }, [loadServerBilling]);

  useEffect(() => {
    let cancelled = false;
    async function syncCartFromServer() {
      try {
        const headers = buildCustomerHeaders(testUserId);
        const cartRes = await apiRequest('/cart', { headers });
        const latestCart = cartRes?.data || cartRes;
        if (!cancelled && latestCart && Array.isArray(latestCart.items) && onCartUpdated) {
          onCartUpdated(latestCart, { openDrawer: false });
        }
      } catch (_) {
        // Keep current cart state if /cart is unavailable
      }
    }
    syncCartFromServer();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testUserId]);



  const showBillingPlaceholder = billing === null && loadingBilling;
  const subtotal = Number(billing?.subtotal ?? cart?.subtotal ?? 0);
  const gstAmount = Number(billing?.gstAmount ?? 0);
  const totalWeightGrams = Number(billing?.totalWeightGrams ?? 0);
  const shippingAmount = Number(billing?.shippingAmount ?? 0);
  const grandTotal = Number(billing?.grandTotal ?? subtotal);

  async function handlePlaceOrder(e) {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');
    clearUnlockTimer();

    if (items.length === 0) {
      setErrorMsg('Your cart is empty. Add items before checking out.');
      return;
    }

    const activeAddr = !useAnotherAddress && savedPrimaryAddr ? savedPrimaryAddr : newDeliveryAddr;

    if (
      !activeAddr.full_name?.trim() ||
      !activeAddr.phone?.trim() ||
      !activeAddr.line1?.trim() ||
      !activeAddr.city?.trim() ||
      !activeAddr.state?.trim() ||
      !activeAddr.pincode?.trim()
    ) {
      setErrorMsg('Please complete all required delivery address fields.');
      return;
    }

    const cleanAddr = {
      full_name: activeAddr.full_name.trim(),
      phone: activeAddr.phone.trim(),
      line1: activeAddr.line1.trim(),
      line2: (activeAddr.line2 || '').trim(),
      city: activeAddr.city.trim(),
      state: activeAddr.state.trim(),
      pincode: activeAddr.pincode.trim()
    };

    const shippingPayload = {
      shipping_name: cleanAddr.full_name,
      shipping_phone: cleanAddr.phone,
      shipping_address: formatFullAddress(cleanAddr),
      shipping_address_json: cleanAddr,
      customer_email: contact.email.trim(),
      items
    };

    setSubmitting(true);
    try {
      const headers = buildCustomerHeaders(testUserId);

      let orderId = pendingOrder?.id || null;
      let orderNumber = pendingOrder?.orderNumber || null;

      if (!orderId) {
        if (useAnotherAddress) {
          try {
            if (defaultAddressId) {
              await apiRequest(`/addresses/${defaultAddressId}`, {
                method: 'PATCH',
                headers,
                body: JSON.stringify({ ...cleanAddr, is_default: true })
              });
            } else {
              const createdAddr = await apiRequest('/addresses', {
                method: 'POST',
                headers,
                body: JSON.stringify({ ...cleanAddr, is_default: true })
              });
              if (createdAddr?.id) {
                setDefaultAddressId(createdAddr.id);
              }
            }
          } catch (_) {
            // Non-blocking if guest/unauthenticated
          }
        }

        const orderRes = await apiRequest('/orders', {
          method: 'POST',
          headers,
          body: JSON.stringify(shippingPayload)
        });

        const createdOrder = orderRes?.data || orderRes;
        orderId = createdOrder?.id || createdOrder?.order_id;
        orderNumber = createdOrder?.order_number || orderId;
        if (!orderId) {
          throw new Error('Order was created without a valid order ID.');
        }
        setPendingOrder({ id: orderId, orderNumber });
      }

      const finalOrderAmount = Number(grandTotal).toFixed(2);

      const payuRes = await apiRequest('/payu/initiate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          order_id: orderId,
          amount: finalOrderAmount,
          firstname: cleanAddr.full_name,
          email: contact.email.trim(),
          phone: cleanAddr.phone,
          productinfo: `Subh Collection Order #${orderNumber}`
        })
      });

      const payuData = payuRes?.data || payuRes;
      if (!payuData?.action || !payuData?.params) {
        throw new Error('Failed to initialize PayU checkout parameters.');
      }

      unlockTimerRef.current = window.setTimeout(() => {
        setSubmitting(false);
      }, 6000);

      submitPayUForm(payuData.action, payuData.params);
    } catch (err) {
      clearUnlockTimer();
      setErrorMsg(err.message);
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
        <span className="sub-meta">Secure PayU Checkout · Subh Collection</span>
      </div>

      {errorMsg && (
        <div className="error-box" style={{ marginBottom: '16px' }}>
          {errorMsg}
        </div>
      )}

      {items.length === 0 ? (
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
          <div className="checkout-left-col">
            <section className="checkout-step-card">
              <div className="step-head">
                <span className="step-num">1</span>
                <div>
                  <h3>Account &amp; Receipt Details</h3>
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

            <section className="checkout-step-card">
              <div
                className="step-head"
                style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span className="step-num">2</span>
                  <div>
                    <h3>Delivery Address</h3>
                    <p className="sub-meta">
                      {!useAnotherAddress && savedPrimaryAddr
                        ? addressSourceLabel
                        : 'Enter another delivery address'}
                    </p>
                  </div>
                </div>

                {savedPrimaryAddr && (
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => setUseAnotherAddress((prev) => !prev)}
                  >
                    {useAnotherAddress ? `← Use ${addressSourceLabel}` : '+ Use Another Address'}
                  </button>
                )}
              </div>

              {loadingDetails ? (
                <p className="status-text">Loading delivery address...</p>
              ) : !useAnotherAddress && savedPrimaryAddr ? (
                <div className="checkout-addr-card selected" style={{ cursor: 'default' }}>
                  <div className="checkout-addr-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <strong>{savedPrimaryAddr.full_name}</strong>
                      <span className="default-badge">
                        {addressSourceLabel === 'Last Delivery Address' ? 'LAST USED' : 'DEFAULT'}
                      </span>
                    </div>
                    <span className="sub-meta">{savedPrimaryAddr.phone}</span>
                  </div>

                  <p className="address-text">
                    {savedPrimaryAddr.line1}
                    {savedPrimaryAddr.line2 ? `, ${savedPrimaryAddr.line2}` : ''},{' '}
                    {savedPrimaryAddr.city}, {savedPrimaryAddr.state} -{' '}
                    <strong>{savedPrimaryAddr.pincode}</strong>
                  </p>

                  <div className="deliver-here-tag">✓ Delivering to this address</div>
                </div>
              ) : (
                <div className="address-form-box" style={{ marginBottom: 0 }}>
                  <div className="form-grid-2">
                    <label>
                      Recipient Full Name
                      <input
                        type="text"
                        required
                        value={newDeliveryAddr.full_name}
                        onChange={(e) =>
                          setNewDeliveryAddr({ ...newDeliveryAddr, full_name: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Recipient Mobile Number
                      <input
                        type="tel"
                        required
                        value={newDeliveryAddr.phone}
                        onChange={(e) =>
                          setNewDeliveryAddr({ ...newDeliveryAddr, phone: e.target.value })
                        }
                      />
                    </label>
                  </div>

                  <div className="form-grid-2">
                    <label>
                      House / Building / Street
                      <input
                        type="text"
                        required
                        value={newDeliveryAddr.line1}
                        onChange={(e) =>
                          setNewDeliveryAddr({ ...newDeliveryAddr, line1: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Landmark / Area (Optional)
                      <input
                        type="text"
                        value={newDeliveryAddr.line2}
                        onChange={(e) =>
                          setNewDeliveryAddr({ ...newDeliveryAddr, line2: e.target.value })
                        }
                      />
                    </label>
                  </div>

                  <div className="form-grid-3">
                    <label>
                      City / District
                      <input
                        type="text"
                        required
                        value={newDeliveryAddr.city}
                        onChange={(e) =>
                          setNewDeliveryAddr({ ...newDeliveryAddr, city: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      State
                      <input
                        type="text"
                        required
                        value={newDeliveryAddr.state}
                        onChange={(e) =>
                          setNewDeliveryAddr({ ...newDeliveryAddr, state: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      PIN Code
                      <input
                        type="text"
                        maxLength="6"
                        required
                        value={newDeliveryAddr.pincode}
                        onChange={(e) =>
                          setNewDeliveryAddr({ ...newDeliveryAddr, pincode: e.target.value })
                        }
                      />
                    </label>
                  </div>
                </div>
              )}
            </section>
          </div>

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
              <span>{showBillingPlaceholder ? '...' : `₹${subtotal.toFixed(2)}`}</span>
            </div>

            <div className="billing-row">
              <span>GST (CGST + SGST)</span>
              <span>{showBillingPlaceholder ? '...' : `₹${gstAmount.toFixed(2)}`}</span>
            </div>

            <div className="billing-row">
              <span>
                Delivery Charges <small className="sub-meta">({totalWeightGrams}g)</small>
              </span>
              <span className={shippingAmount === 0 ? 'free-text' : ''}>
                {showBillingPlaceholder
                  ? '...'
                  : shippingAmount === 0
                  ? 'FREE'
                  : `₹${shippingAmount.toFixed(2)}`}
              </span>
            </div>

            <div className="billing-divider" />

            <div className="billing-total-row">
              <span>Amount Payable</span>
              <strong>{showBillingPlaceholder ? '...' : `₹${grandTotal.toFixed(2)}`}</strong>
            </div>

            <button
              type="submit"
              className="primary-btn full checkout-cta"
              disabled={submitting || loadingDetails || billing === null}
            >
              {submitting
                ? 'Redirecting to PayU...'
                : `Pay with PayU · ₹${grandTotal.toFixed(2)}`}
            </button>

            <p className="shipping-hint" style={{ marginTop: '10px', textAlign: 'center' }}>
              UPI, Cards &amp; NetBanking via PayU India · Instant order tracking
            </p>
          </aside>
        </form>
      )}
    </main>
  );
}