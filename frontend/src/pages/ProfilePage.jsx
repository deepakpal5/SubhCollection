import { useEffect, useState, useCallback, useRef } from 'react';
import { apiRequest } from '../api';
import { buildCustomerHeaders, safeWriteStorage } from '../storage';

const EMPTY_ADDRESS = {
  full_name: '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  pincode: '',
  is_default: false
};

const TRACK_STEPS = ['pending_payment', 'paid', 'packed', 'shipped', 'delivered'];

function getStepIndex(status) {
  const idx = TRACK_STEPS.indexOf(status);
  return idx === -1 ? 0 : idx;
}

function resolveAvatarUrl(user) {
  return user?.photourl || user?.photoUrl || user?.avatar_url || '';
}

export default function ProfilePage({
  testUserId,
  currentUser,
  onUserUpdated,
  onOpenAuth,
  onLogout,
  onNavigate,
  initialSection = 'orders'
}) {
  const isAuthenticated = Boolean(currentUser);
  const dpInputRef = useRef(null);

  const [section, setSection] = useState(initialSection);
  const [profile, setProfile] = useState(isAuthenticated ? currentUser : null);
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');

  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderFilter, setOrderFilter] = useState('all');

  const [addresses, setAddresses] = useState([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [editingAddrId, setEditingAddrId] = useState(null);
  const [addrForm, setAddrForm] = useState(EMPTY_ADDRESS);
  const [savingAddr, setSavingAddr] = useState(false);

  const [editingInfo, setEditingInfo] = useState(false);
  const [infoForm, setInfoForm] = useState({ full_name: '', phone: '' });
  const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '' });
  const [uploadingDp, setUploadingDp] = useState(false);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (!isAuthenticated) {
      setProfile(null);
      setOrders([]);
      setAddresses([]);
      setShowAddrForm(false);
      setEditingAddrId(null);
      setEditingInfo(false);
      setInfoForm({ full_name: '', phone: '' });
      setPwdForm({ current_password: '', new_password: '' });
      setBannerError('');
      setBannerSuccess('');
    } else {
      setProfile(currentUser);
      setInfoForm({
        full_name: currentUser?.full_name || currentUser?.name || '',
        phone: currentUser?.phone || currentUser?.mobile || ''
      });
    }
  }, [isAuthenticated, currentUser]);

  const loadProfile = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const data = await apiRequest('/auth/me', {
        headers: buildCustomerHeaders(testUserId)
      });
      setProfile(data);
      setInfoForm({
        full_name: data.full_name || data.name || '',
        phone: data.phone || data.mobile || ''
      });
    } catch (err) {
      console.error('Profile load:', err.message);
    }
  }, [isAuthenticated, testUserId]);

  const loadOrders = useCallback(async () => {
    if (!isAuthenticated) {
      setOrders([]);
      return;
    }
    setLoadingOrders(true);
    setBannerError('');
    try {
      const data = await apiRequest('/orders/my', {
        headers: buildCustomerHeaders(testUserId)
      });
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      setBannerError(err.message);
    } finally {
      setLoadingOrders(false);
    }
  }, [isAuthenticated, testUserId]);

  const loadAddresses = useCallback(async () => {
    if (!isAuthenticated) {
      setAddresses([]);
      return;
    }
    setLoadingAddresses(true);
    setBannerError('');
    try {
      const data = await apiRequest('/addresses', {
        headers: buildCustomerHeaders(testUserId)
      });
      setAddresses(Array.isArray(data) ? data : []);
    } catch (err) {
      setBannerError(err.message);
    } finally {
      setLoadingAddresses(false);
    }
  }, [isAuthenticated, testUserId]);

  useEffect(() => {
    if (isAuthenticated) {
      loadProfile();
    }
  }, [isAuthenticated, loadProfile]);

  useEffect(() => {
    setBannerError('');
    setBannerSuccess('');
    if (!isAuthenticated) return;
    if (section === 'orders') loadOrders();
    if (section === 'addresses') loadAddresses();
  }, [isAuthenticated, section, loadOrders, loadAddresses]);

  function handleLogoutClick() {
    safeWriteStorage('subh_token', '');
    safeWriteStorage('subh_user', '');
    try {
      localStorage.removeItem('subh_token');
      localStorage.removeItem('subh_user');
      sessionStorage.removeItem('subh_token');
      sessionStorage.removeItem('subh_user');
    } catch {
      // Ignore storage access errors
    }
    setProfile(null);
    setOrders([]);
    setAddresses([]);
    if (onLogout) onLogout();
  }

  function triggerDpPicker() {
    if (!uploadingDp && dpInputRef.current) {
      dpInputRef.current.click();
    }
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read selected image file.'));
      reader.readAsDataURL(file);
    });
  }

  async function handleDpFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setBannerError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setBannerError('Profile picture must be smaller than 2 MB.');
      return;
    }

    setUploadingDp(true);
    setBannerError('');
    setBannerSuccess('');

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const headers = buildCustomerHeaders(testUserId);
      let updatedUser = {
        ...profile,
        photourl: dataUrl,
        avatar_url: dataUrl
      };

      try {
        const res = await apiRequest('/auth/profile', {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ photourl: dataUrl, avatar_url: dataUrl })
        });
        if (res && typeof res === 'object' && (res.id || res.email)) {
          updatedUser = { ...updatedUser, ...res, photourl: res.photourl || dataUrl };
        }
      } catch {
        // Keep local preview & storage sync if backend profile route doesn't persist photourl yet
      }

      setProfile(updatedUser);
      safeWriteStorage('subh_user', JSON.stringify(updatedUser));
      if (onUserUpdated) onUserUpdated(updatedUser);
      setBannerSuccess('Profile picture updated.');
    } catch (err) {
      setBannerError(err.message || 'Unable to update profile picture.');
    } finally {
      setUploadingDp(false);
    }
  }

  function handleRemoveDp() {
    const updatedUser = {
      ...profile,
      photourl: '',
      avatar_url: ''
    };
    setProfile(updatedUser);
    safeWriteStorage('subh_user', JSON.stringify(updatedUser));
    if (onUserUpdated) onUserUpdated(updatedUser);
    apiRequest('/auth/profile', {
      method: 'PATCH',
      headers: buildCustomerHeaders(testUserId),
      body: JSON.stringify({ photourl: null, avatar_url: null })
    }).catch(() => {});
    setBannerSuccess('Profile picture removed.');
  }

  function openAddAddress() {
    setEditingAddrId(null);
    setAddrForm({
      ...EMPTY_ADDRESS,
      full_name: profile?.full_name || profile?.name || '',
      phone: profile?.phone || profile?.mobile || ''
    });
    setShowAddrForm(true);
  }

  async function handleCancelOrder(orderId, orderNumber) {
    if (!window.confirm(`Cancel order ${orderNumber}? Stock will be released.`)) return;
    setBannerError('');
    setBannerSuccess('');
    try {
      await apiRequest(`/orders/${orderId}/cancel`, {
        method: 'PATCH',
        headers: buildCustomerHeaders(testUserId)
      });
      setBannerSuccess(`Order ${orderNumber} has been cancelled.`);
      await loadOrders();
    } catch (err) {
      setBannerError(err.message);
    }
  }

  function openEditAddress(addr) {
    setEditingAddrId(addr.id);
    setAddrForm({
      full_name: addr.full_name,
      phone: addr.phone,
      line1: addr.line1,
      line2: addr.line2 || '',
      city: addr.city,
      state: addr.state,
      pincode: addr.pincode,
      is_default: Number(addr.is_default) === 1
    });
    setShowAddrForm(true);
  }

  async function handleSaveAddress(e) {
    e.preventDefault();
    setSavingAddr(true);
    setBannerError('');
    setBannerSuccess('');
    try {
      if (editingAddrId) {
        await apiRequest(`/addresses/${editingAddrId}`, {
          method: 'PATCH',
          headers: buildCustomerHeaders(testUserId),
          body: JSON.stringify(addrForm)
        });
        setBannerSuccess('Delivery address updated.');
      } else {
        await apiRequest('/addresses', {
          method: 'POST',
          headers: buildCustomerHeaders(testUserId),
          body: JSON.stringify(addrForm)
        });
        setBannerSuccess('New delivery address added.');
      }
      setShowAddrForm(false);
      setEditingAddrId(null);
      await loadAddresses();
    } catch (err) {
      setBannerError(err.message);
    } finally {
      setSavingAddr(false);
    }
  }

  async function handleSetDefaultAddress(addrId) {
    setBannerError('');
    setBannerSuccess('');
    try {
      await apiRequest(`/addresses/${addrId}`, {
        method: 'PATCH',
        headers: buildCustomerHeaders(testUserId),
        body: JSON.stringify({ is_default: true })
      });
      setBannerSuccess('Default delivery address updated.');
      await loadAddresses();
    } catch (err) {
      setBannerError(err.message);
    }
  }

  async function handleDeleteAddress(addrId) {
    if (!window.confirm('Delete this saved address?')) return;
    setBannerError('');
    setBannerSuccess('');
    try {
      await apiRequest(`/addresses/${addrId}`, {
        method: 'DELETE',
        headers: buildCustomerHeaders(testUserId)
      });
      setBannerSuccess('Address removed.');
      await loadAddresses();
    } catch (err) {
      setBannerError(err.message);
    }
  }

  async function handleSaveProfileInfo(e) {
    e.preventDefault();
    setBannerError('');
    setBannerSuccess('');
    try {
      const updated = await apiRequest('/auth/profile', {
        method: 'PATCH',
        headers: buildCustomerHeaders(testUserId),
        body: JSON.stringify(infoForm)
      });
      const merged = { ...profile, ...updated };
      setProfile(merged);
      safeWriteStorage('subh_user', JSON.stringify(merged));
      if (onUserUpdated) onUserUpdated(merged);
      setEditingInfo(false);
      setBannerSuccess('Personal information updated.');
    } catch (err) {
      setBannerError(err.message);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setBannerError('');
    setBannerSuccess('');
    try {
      await apiRequest('/auth/password', {
        method: 'PATCH',
        headers: buildCustomerHeaders(testUserId),
        body: JSON.stringify(pwdForm)
      });
      setPwdForm({ current_password: '', new_password: '' });
      setBannerSuccess('Password changed successfully.');
    } catch (err) {
      setBannerError(err.message);
    }
  }

  if (!isAuthenticated) {
    return (
      <main className="catalog-main">
        <div
          className="profile-panel-card"
          style={{ maxWidth: '520px', margin: '24px auto', textAlign: 'center' }}
        >
          <span className="drawer-eyebrow">Subh Collection · Account</span>
          <h2 style={{ margin: '6px 0 8px' }}>You are signed out</h2>
          <p className="sub-meta" style={{ marginBottom: '18px' }}>
            Sign in to view your orders, saved delivery addresses, and profile details.
          </p>
          <button type="button" className="primary-btn" onClick={onOpenAuth}>
            Sign In / Create Account
          </button>
        </div>
      </main>
    );
  }

  const displayName = profile?.full_name || profile?.name || 'Subh Member';
  const avatarUrl = resolveAvatarUrl(profile);
  const isAdminUser = String(currentUser?.role || '').toLowerCase() === 'admin';
  const filteredOrders = orders.filter((o) =>
    orderFilter === 'all' ? true : o.order_status === orderFilter
  );

  return (
    <main className="catalog-main profile-layout">
      <input
        ref={dpInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: 'none' }}
        onChange={handleDpFileChange}
      />

      <aside className="profile-sidebar">
        <div className="profile-hello-card profile-hero-card">
          <div className="dp-upload-wrap">
            <button
              type="button"
              className="avatar-circle dp-avatar-btn"
              onClick={triggerDpPicker}
              title="Update Profile Picture"
              aria-label="Update Profile Picture"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt={displayName} className="dp-avatar-img" />
              ) : (
                displayName[0].toUpperCase()
              )}
              <span className="dp-camera-badge">{uploadingDp ? '…' : '✎'}</span>
            </button>
          </div>

          <div className="profile-identity-meta">
            <span className="drawer-eyebrow">Subh Collection Member</span>
            <strong className="hello-name">{displayName}</strong>
            {profile?.email && <div className="email-text">{profile.email} </div>}
            <button
              type="button"
              className="dp-text-btn"
              onClick={triggerDpPicker}
              disabled={uploadingDp}
            >
              {uploadingDp ? 'Uploading DP...' : avatarUrl ? 'Change Photo' : 'Upload Photo'}
            </button>
          </div>
        </div>

        <nav className="profile-nav-card">
          <button
            type="button"
            className={`profile-nav-item ${section === 'orders' ? 'active' : ''}`}
            onClick={() => setSection('orders')}
          >
            <span>My Orders</span>
            <span>›</span>
          </button>

          <button
            type="button"
            className={`profile-nav-item ${section === 'addresses' ? 'active' : ''}`}
            onClick={() => setSection('addresses')}
          >
            <span>Manage Addresses</span>
            <span>›</span>
          </button>

          <button
            type="button"
            className={`profile-nav-item ${section === 'info' ? 'active' : ''}`}
            onClick={() => setSection('info')}
          >
            <span>Profile Information</span>
            <span>›</span>
          </button>

          {isAdminUser && (
            <button
              type="button"
              className="profile-nav-item admin-link"
              onClick={() => onNavigate('admin')}
            >
              <span>Admin Console</span>
              <span>⚙</span>
            </button>
          )}

          <button
            type="button"
            className="profile-nav-item logout"
            onClick={handleLogoutClick}
          >
            <span>Logout</span>
            <span>↪</span>
          </button>
        </nav>
      </aside>

      <section className="profile-content">
        {bannerError && <div className="error-box">{bannerError}</div>}
        {bannerSuccess && <div className="success-box">{bannerSuccess}</div>}

        {section === 'orders' && (
          <div className="profile-panel-card">
            <div className="orders-header">
              <div>
                <h2>My Orders ({orders.length})</h2>
                <p className="sub-meta">Track packages, view items, and check payment status.</p>
              </div>
              <div className="topbar-actions">
                <select
                  className="filter-select"
                  value={orderFilter}
                  onChange={(e) => setOrderFilter(e.target.value)}
                >
                  <option value="all">All Orders</option>
                  <option value="paid">Paid</option>
                  <option value="packed">Packed</option>
                  <option value="shipped">Shipped</option>
                  <option value="delivered">Delivered</option>
                  <option value="pending_payment">Pending Payment</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <button type="button" className="ghost-btn" onClick={loadOrders}>
                  Refresh
                </button>
              </div>
            </div>

            {loadingOrders ? (
              <p className="status-text">Loading your orders...</p>
            ) : filteredOrders.length === 0 ? (
              <p className="status-text">No orders found in this filter.</p>
            ) : (
              <div className="orders-list">
                {filteredOrders.map((ord) => {
                  const isCancelled =
                    ord.order_status === 'cancelled' || ord.order_status === 'refunded';
                  const currentStep = getStepIndex(ord.order_status);

                  return (
                    <div
                      key={ord.id}
                      className={`order-card ${isCancelled ? 'is-cancelled' : ''}`}
                    >
                      <div className="order-card-top">
                        <div>
                          <strong className="order-num">{ord.order_number}</strong>
                          <div className="sub-meta">
                            Ordered on {new Date(ord.created_at).toLocaleString()}
                          </div>
                        </div>
                        <div className="order-badges">
                          <span className={`status-pill ${ord.order_status}`}>
                            {ord.order_status.replace('_', ' ')}
                          </span>
                          {ord.payment_status && (
                            <span className="payment-tag">
                              Payment: <strong>{ord.payment_status}</strong>
                            </span>
                          )}
                        </div>
                      </div>

                      {isCancelled ? (
                        <div className="order-tracker cancelled-track">
                          <div className="track-step done">
                            <span className="track-dot" />
                            <span className="track-label">Placed</span>
                          </div>
                          <div className="track-step cancelled-step">
                            <span className="track-dot cancelled-dot" />
                            <span className="track-label">
                              {ord.order_status === 'refunded' ? 'Refunded' : 'Cancelled'}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="order-tracker">
                          {['Placed', 'Paid', 'Packed', 'Shipped', 'Delivered'].map(
                            (label, idx) => (
                              <div
                                key={label}
                                className={`track-step ${idx <= currentStep ? 'done' : ''}`}
                              >
                                <span className="track-dot" />
                                <span className="track-label">{label}</span>
                              </div>
                            )
                          )}
                        </div>
                      )}

                      <div className="order-items-box">
                        {(ord.items || []).map((item, idx) => (
                          <div key={idx} className="order-line-item">
                            <span>
                              {item.product_title} ({item.variant_label}) × {item.quantity}
                            </span>
                            <strong>₹{Number(item.line_total).toFixed(2)}</strong>
                          </div>
                        ))}
                      </div>

                      <div className="order-card-foot">
                        <div className="sub-meta">
                          Deliver to: <strong>{ord.shipping_name}</strong> ({ord.shipping_phone}) ·{' '}
                          {ord.shipping_address}
                          {ord.courier_name || ord.tracking_awb ? (
                            <div className="tracking-chip">
                              Courier: {ord.courier_name || 'Assigned'} · AWB:{' '}
                              <strong>{ord.tracking_awb || 'Pending'}</strong>
                            </div>
                          ) : null}
                        </div>

                        <div className="order-foot-right">
                          {['pending_payment', 'paid'].includes(ord.order_status) && (
                            <button
                              type="button"
                              className="cancel-order-btn"
                              onClick={() => handleCancelOrder(ord.id, ord.order_number)}
                            >
                              Cancel Order
                            </button>
                          )}
                          <strong className="order-total">
                            ₹{Number(ord.total_amount).toFixed(2)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {section === 'addresses' && (
          <div className="profile-panel-card">
            <div className="orders-header">
              <div>
                <h2>Manage Addresses</h2>
                <p className="sub-meta">Save home, mandir, or office addresses for fast checkout.</p>
              </div>
              {!showAddrForm && (
                <button type="button" className="primary-btn" onClick={openAddAddress}>
                  + Add a New Address
                </button>
              )}
            </div>

            {showAddrForm && (
              <form onSubmit={handleSaveAddress} className="address-form-box">
                <h4>{editingAddrId ? 'Edit Delivery Address' : 'Add a New Delivery Address'}</h4>
                <div className="form-grid-2">
                  <label>
                    Recipient Full Name
                    <input
                      type="text"
                      required
                      value={addrForm.full_name}
                      onChange={(e) => setAddrForm({ ...addrForm, full_name: e.target.value })}
                    />
                  </label>
                  <label>
                    10-Digit Mobile Number
                    <input
                      type="tel"
                      required
                      value={addrForm.phone}
                      onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                    />
                  </label>
                </div>

                <div className="form-grid-2">
                  <label>
                    Address Line 1 (House No, Building, Street)
                    <input
                      type="text"
                      required
                      value={addrForm.line1}
                      onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })}
                    />
                  </label>
                  <label>
                    Address Line 2 (Landmark / Area - Optional)
                    <input
                      type="text"
                      value={addrForm.line2}
                      onChange={(e) => setAddrForm({ ...addrForm, line2: e.target.value })}
                    />
                  </label>
                </div>

                <div className="form-grid-3">
                  <label>
                    City / District
                    <input
                      type="text"
                      required
                      value={addrForm.city}
                      onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                    />
                  </label>
                  <label>
                    State
                    <input
                      type="text"
                      required
                      value={addrForm.state}
                      onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                    />
                  </label>
                  <label>
                    PIN Code
                    <input
                      type="text"
                      required
                      maxLength="6"
                      value={addrForm.pincode}
                      onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })}
                    />
                  </label>
                </div>

                <label className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={addrForm.is_default}
                    onChange={(e) => setAddrForm({ ...addrForm, is_default: e.target.checked })}
                  />
                  Make this my default delivery address
                </label>

                <div className="topbar-actions" style={{ marginTop: '8px' }}>
                  <button type="submit" className="primary-btn" disabled={savingAddr}>
                    {savingAddr ? 'Saving...' : 'Save Address'}
                  </button>
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => {
                      setShowAddrForm(false);
                      setEditingAddrId(null);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {loadingAddresses ? (
              <p className="status-text">Loading saved addresses...</p>
            ) : addresses.length === 0 ? (
              <p className="status-text">
                No saved addresses yet. Click &quot;+ Add a New Address&quot; above.
              </p>
            ) : (
              <div className="address-list">
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className={`address-card ${Number(addr.is_default) === 1 ? 'default' : ''}`}
                  >
                    <div className="address-card-head">
                      <div>
                        <strong>{addr.full_name}</strong> · <span>{addr.phone}</span>
                        {Number(addr.is_default) === 1 && (
                          <span className="default-badge">DEFAULT</span>
                        )}
                      </div>
                      <div className="topbar-actions">
                        {Number(addr.is_default) !== 1 && (
                          <button
                            type="button"
                            className="ghost-btn"
                            onClick={() => handleSetDefaultAddress(addr.id)}
                          >
                            Set Default
                          </button>
                        )}
                        <button
                          type="button"
                          className="ghost-btn"
                          onClick={() => openEditAddress(addr)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="remove-link"
                          onClick={() => handleDeleteAddress(addr.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    <p className="address-text">
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} -{' '}
                      <strong>{addr.pincode}</strong>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === 'info' && (
          <div className="profile-panel-card">
            <div className="orders-header">
              <h2>Personal Information</h2>
              {!editingInfo && (
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => setEditingInfo(true)}
                >
                  Edit Profile
                </button>
              )}
            </div>

        
            <form onSubmit={handleSaveProfileInfo} className="admin-form">
              <div className="form-grid-2">
                <label>
                  Full Name
                  <input
                    type="text"
                    required
                    disabled={!editingInfo}
                    value={infoForm.full_name}
                    onChange={(e) => setInfoForm({ ...infoForm, full_name: e.target.value })}
                  />
                </label>
                <label>
                  Mobile Number
                  <input
                    type="tel"
                    required
                    disabled={!editingInfo}
                    value={infoForm.phone}
                    onChange={(e) => setInfoForm({ ...infoForm, phone: e.target.value })}
                  />
                </label>
              </div>

              <div className="form-grid-2">
                <label>
                  Email Address (Login ID)
                  <input type="email" disabled value={profile?.email || ''} />
                </label>
                <label>
                  Account Role
                  <input type="text" disabled value={profile?.role || 'Customer'} />
                </label>
              </div>

              {editingInfo && (
                <div className="topbar-actions">
                  <button type="submit" className="primary-btn">
                    Save Changes
                  </button>
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => {
                      setEditingInfo(false);
                      setInfoForm({
                        full_name: profile?.full_name || profile?.name || '',
                        phone: profile?.phone || profile?.mobile || ''
                      });
                    }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </form>

            <hr style={{ border: 'none', borderTop: '1px solid #eadfd0', margin: '24px 0' }} />

            <h3>Change Password</h3>
            <form onSubmit={handleChangePassword} className="admin-form">
              <div className="form-grid-2">
                <label>
                  Current Password
                  <input
                    type="password"
                    required
                    value={pwdForm.current_password}
                    onChange={(e) =>
                      setPwdForm({ ...pwdForm, current_password: e.target.value })
                    }
                  />
                </label>
                <label>
                  New Password (min 6 characters)
                  <input
                    type="password"
                    required
                    minLength="6"
                    value={pwdForm.new_password}
                    onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                  />
                </label>
              </div>
              <button type="submit" className="primary-btn" style={{ alignSelf: 'flex-start' }}>
                Update Password
              </button>
            </form>
          </div>
        )}
      </section>
    </main>
  );
}