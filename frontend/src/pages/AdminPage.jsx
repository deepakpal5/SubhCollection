import { useEffect, useState, useCallback } from 'react';
import { apiRequest } from '../api';
import { buildAdminHeaders, safeReadStorage, safeWriteStorage } from '../storage';

const EMPTY_VARIANT = () => ({
  sku: '',
  variant_label: '',
  color: '',
  price: '',
  stock_qty: '10',
  weight_grams: '250'
});

const ORDER_STATUSES = [
  'pending_payment',
  'paid',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'refunded'
];

export default function AdminPage({ currentUser }) {
  const [adminOrders, setAdminOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [adminError, setAdminError] = useState('');
  const [adminSuccess, setAdminSuccess] = useState('');
  const [creatingProduct, setCreatingProduct] = useState(false);

  const [uploadingImage, setUploadingImage] = useState(false);
  const [adminProducts, setAdminProducts] = useState([]);
  const [stockEdits, setStockEdits] = useState({});

  const [editingProductId, setEditingProductId] = useState(null);
  const [productEditForm, setProductEditForm] = useState({
    title: '',
    description: '',
    care_instructions: '',
    image_url: '',
    is_active: true
  });

  const [isTestAdmin, setIsTestAdmin] = useState(
    () => safeReadStorage('subh_test_admin') === '1'
  );
  const [orderEdits, setOrderEdits] = useState({});

  const [newProduct, setNewProduct] = useState({
    category_slug: 'kanha-dresses',
    title: '',
    description: '',
    care_instructions: 'Gentle hand wash or dry clean only.',
    is_fragile: false,
    is_returnable: true,
    image_url: '',
    variants: [EMPTY_VARIANT()]
  });

  const loadAdminOrders = useCallback(async () => {
    setLoadingOrders(true);
    setAdminError('');
    try {
      const data = await apiRequest('/admin/orders', {
        headers: buildAdminHeaders(isTestAdmin)
      });
      setAdminOrders(data);
      const nextEdits = {};
      data.forEach((o) => {
        nextEdits[o.id] = {
          order_status: o.order_status,
          tracking_awb: o.tracking_awb || '',
          courier_name: o.courier_name || ''
        };
      });
      setOrderEdits(nextEdits);
    } catch (err) {
      setAdminError(err.message);
    } finally {
      setLoadingOrders(false);
    }
  }, [isTestAdmin]);

  const loadAdminProducts = useCallback(async () => {
    try {
      const data = await apiRequest('/admin/products', {
        headers: buildAdminHeaders(isTestAdmin)
      });
      setAdminProducts(data);
      const nextStocks = {};
      data.forEach((p) =>
        (p.variants || []).forEach((v) => {
          nextStocks[v.id] = v.stock_qty;
        })
      );
      setStockEdits(nextStocks);
    } catch (err) {
      console.error('Admin products error:', err.message);
    }
  }, [isTestAdmin]);

  useEffect(() => {
    loadAdminOrders();
    loadAdminProducts();
  }, [loadAdminOrders, loadAdminProducts]);

  async function handleImageFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setAdminError('');
    try {
      const formData = new FormData();
      formData.append('image', file);
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const res = await fetch(`${apiUrl}/admin/upload`, {
        method: 'POST',
        headers: buildAdminHeaders(isTestAdmin),
        body: formData
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Upload failed');
      setNewProduct((prev) => ({ ...prev, image_url: json.data.image_url }));
    } catch (err) {
      setAdminError(err.message);
    } finally {
      setUploadingImage(false);
    }
  }

  async function handleUpdateStock(variantId) {
    setAdminError('');
    setAdminSuccess('');
    try {
      await apiRequest(`/admin/variants/${variantId}/stock`, {
        method: 'PATCH',
        headers: buildAdminHeaders(isTestAdmin),
        body: JSON.stringify({ stock_qty: Number(stockEdits[variantId]) })
      });
      setAdminSuccess(`Updated stock for variant #${variantId}.`);
      await loadAdminProducts();
    } catch (err) {
      setAdminError(err.message);
    }
  }

  function startEditingProduct(prod) {
    setEditingProductId(prod.id);
    setProductEditForm({
      title: prod.title || '',
      description: prod.description || '',
      care_instructions: prod.care_instructions || '',
      image_url: prod.primary_image || '',
      is_active: Number(prod.is_active) === 1
    });
  }

  async function handleSaveProductEdit(productId) {
    setAdminError('');
    setAdminSuccess('');
    try {
      await apiRequest(`/admin/products/${productId}`, {
        method: 'PATCH',
        headers: buildAdminHeaders(isTestAdmin),
        body: JSON.stringify(productEditForm)
      });
      setEditingProductId(null);
      setAdminSuccess(`Updated product #${productId}.`);
      await loadAdminProducts();
    } catch (err) {
      setAdminError(err.message);
    }
  }

  async function handleDeleteProduct(productId, title) {
    if (!window.confirm(`Delete or archive "${title}"?`)) return;
    setAdminError('');
    setAdminSuccess('');
    try {
      const res = await apiRequest(`/admin/products/${productId}`, {
        method: 'DELETE',
        headers: buildAdminHeaders(isTestAdmin)
      });
      setAdminSuccess(res.message || `Removed "${title}".`);
      if (editingProductId === productId) setEditingProductId(null);
      await loadAdminProducts();
    } catch (err) {
      setAdminError(err.message);
    }
  }

  function updateVariantField(index, field, value) {
    setNewProduct((prev) => ({
      ...prev,
      variants: prev.variants.map((v, i) => (i === index ? { ...v, [field]: value } : v))
    }));
  }

  function addVariantRow() {
    setNewProduct((prev) => ({
      ...prev,
      variants: [...prev.variants, EMPTY_VARIANT()]
    }));
  }

  function removeVariantRow(index) {
    setNewProduct((prev) => {
      if (prev.variants.length <= 1) return prev;
      return {
        ...prev,
        variants: prev.variants.filter((_, i) => i !== index)
      };
    });
  }

  async function handleCreateProduct(e) {
    e.preventDefault();
    setAdminError('');
    setAdminSuccess('');
    setCreatingProduct(true);
    try {
      const cleanedVariants = newProduct.variants.map((v) => ({
        sku: v.sku.trim(),
        variant_label: v.variant_label.trim(),
        color: v.color.trim() || null,
        price: Number(v.price),
        stock_qty: Number(v.stock_qty || 0),
        weight_grams: Number(v.weight_grams || 250)
      }));

      const images = newProduct.image_url.trim()
        ? [{ image_url: newProduct.image_url.trim(), is_primary: 1 }]
        : [];

      const created = await apiRequest('/admin/products', {
        method: 'POST',
        headers: buildAdminHeaders(isTestAdmin),
        body: JSON.stringify({
          category_slug: newProduct.category_slug,
          title: newProduct.title.trim(),
          description: newProduct.description.trim() || null,
          care_instructions: newProduct.care_instructions.trim() || null,
          is_fragile: newProduct.is_fragile ? 1 : 0,
          is_returnable: newProduct.is_returnable ? 1 : 0,
          variants: cleanedVariants,
          images
        })
      });

      setAdminSuccess(
        `Created "${created.title}" (ID #${created.id}, starting at ₹${created.base_price}).`
      );
      setNewProduct({
        category_slug: newProduct.category_slug,
        title: '',
        description: '',
        care_instructions: 'Gentle hand wash or dry clean only.',
        is_fragile: false,
        is_returnable: true,
        image_url: '',
        variants: [EMPTY_VARIANT()]
      });
      await loadAdminProducts();
    } catch (err) {
      setAdminError(err.message);
    } finally {
      setCreatingProduct(false);
    }
  }

  async function handleSaveOrderStatus(orderId) {
    setAdminError('');
    setAdminSuccess('');
    const edit = orderEdits[orderId];
    if (!edit) return;
    try {
      await apiRequest(`/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: buildAdminHeaders(isTestAdmin),
        body: JSON.stringify(edit)
      });
      setAdminSuccess(`Order #${orderId} updated to "${edit.order_status}".`);
      await loadAdminOrders();
    } catch (err) {
      setAdminError(err.message);
    }
  }

  return (
    <main className="catalog-main admin-shell">
      <div className="orders-header">
        <div>
          <h2>Store Admin Console</h2>
          <p className="sub-meta">
            Add Kanha poshak, kids wear, or home decor products and manage order fulfillment.
          </p>
        </div>
        <div className="topbar-actions">
          {!currentUser && (
            <label className="test-user-box">
              <input
                type="checkbox"
                checked={isTestAdmin}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsTestAdmin(checked);
                  safeWriteStorage('subh_test_admin', checked ? '1' : '0');
                }}
              />
              Dev Admin Header
            </label>
          )}
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              loadAdminOrders();
              loadAdminProducts();
            }}
          >
            Refresh All
          </button>
        </div>
      </div>

      {adminError && <div className="error-box">{adminError}</div>}
      {adminSuccess && <div className="success-box">{adminSuccess}</div>}

      <section className="admin-card">
        <h3>Add New Product & Variants</h3>
        <form onSubmit={handleCreateProduct} className="admin-form">
          <div className="form-grid-2">
            <label>
              Category
              <select
                value={newProduct.category_slug}
                onChange={(e) => setNewProduct({ ...newProduct, category_slug: e.target.value })}
              >
                <option value="kanha-dresses">Kanha Dresses</option>
                <option value="kids-dresses">Kids Dresses</option>
                <option value="home-decoration">Home Decoration</option>
              </select>
            </label>

            <label>
              Product Title
              <input
                type="text"
                required
                placeholder="e.g., Velvet Kanha Poshak or Brass Urli"
                value={newProduct.title}
                onChange={(e) => setNewProduct({ ...newProduct, title: e.target.value })}
              />
            </label>
          </div>

          <label>
            Description
            <textarea
              rows="2"
              placeholder="Fabric, craftsmanship, festive occasion, or decor dimensions..."
              value={newProduct.description}
              onChange={(e) => setNewProduct({ ...newProduct, description: e.target.value })}
            />
          </label>

          <div className="form-grid-2">
            <label>
              Care Instructions
              <input
                type="text"
                value={newProduct.care_instructions}
                onChange={(e) =>
                  setNewProduct({ ...newProduct, care_instructions: e.target.value })
                }
              />
            </label>

            <label>
              Upload Product Photo (or paste URL)
              <input type="file" accept="image/*" onChange={handleImageFileChange} />
              {uploadingImage && <small>Uploading image...</small>}
              <input
                type="url"
                placeholder="https://... or auto-filled after upload"
                value={newProduct.image_url}
                onChange={(e) => setNewProduct({ ...newProduct, image_url: e.target.value })}
              />
            </label>
          </div>

          <div className="flags-row">
            <label className="checkbox-inline">
              <input
                type="checkbox"
                checked={newProduct.is_fragile}
                onChange={(e) => setNewProduct({ ...newProduct, is_fragile: e.target.checked })}
              />
              Fragile item (extra protective packing)
            </label>
            <label className="checkbox-inline">
              <input
                type="checkbox"
                checked={newProduct.is_returnable}
                onChange={(e) => setNewProduct({ ...newProduct, is_returnable: e.target.checked })}
              />
              Eligible for return/exchange
            </label>
          </div>

          <div className="variants-editor">
            <div className="variants-head">
              <strong>Variants (Sizes / Ages / Sets)</strong>
              <button type="button" className="ghost-btn" onClick={addVariantRow}>
                + Add Variant
              </button>
            </div>

            {newProduct.variants.map((v, idx) => (
              <div key={idx} className="variant-row-grid">
                <input
                  type="text"
                  required
                  placeholder="SKU (e.g. KH-S3)"
                  value={v.sku}
                  onChange={(e) => updateVariantField(idx, 'sku', e.target.value)}
                />
                <input
                  type="text"
                  required
                  placeholder="Label (e.g. Size 3 / 2-3 Yrs)"
                  value={v.variant_label}
                  onChange={(e) => updateVariantField(idx, 'variant_label', e.target.value)}
                />
                <input
                  type="text"
                  placeholder="Color"
                  value={v.color}
                  onChange={(e) => updateVariantField(idx, 'color', e.target.value)}
                />
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  placeholder="Price ₹"
                  value={v.price}
                  onChange={(e) => updateVariantField(idx, 'price', e.target.value)}
                />
                <input
                  type="number"
                  min="0"
                  required
                  placeholder="Stock"
                  value={v.stock_qty}
                  onChange={(e) => updateVariantField(idx, 'stock_qty', e.target.value)}
                />
                <input
                  type="number"
                  min="1"
                  placeholder="Weight g"
                  value={v.weight_grams}
                  onChange={(e) => updateVariantField(idx, 'weight_grams', e.target.value)}
                />
                {newProduct.variants.length > 1 && (
                  <button
                    type="button"
                    className="remove-link"
                    onClick={() => removeVariantRow(idx)}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>

          <button type="submit" className="primary-btn" disabled={creatingProduct}>
            {creatingProduct ? 'Saving Product...' : 'Publish Product'}
          </button>
        </form>
      </section>

      <section className="admin-card">
        <h3>Catalog & Live Stock Manager ({adminProducts.length} Products)</h3>
        <div className="orders-list">
          {adminProducts.map((prod) => (
            <div key={prod.id} className="order-card">
              <div className="order-card-top">
                <div>
                  <strong>{prod.title}</strong> · <span className="cat-label">{prod.category_name}</span>
                  {Number(prod.is_active) === 0 && (
                    <span className="default-badge" style={{ marginLeft: '8px' }}>HIDDEN</span>
                  )}
                </div>
                <div className="topbar-actions">
                  <span>Base: ₹{Number(prod.base_price).toFixed(2)}</span>
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => startEditingProduct(prod)}
                  >
                    Edit Product
                  </button>
                  <button
                    type="button"
                    className="remove-link"
                    onClick={() => handleDeleteProduct(prod.id, prod.title)}
                  >
                    Delete
                  </button>
                </div>
              </div>

              {editingProductId === prod.id && (
                <div className="address-form-box" style={{ marginTop: '10px' }}>
                  <div className="form-grid-2">
                    <label>
                      Title
                      <input
                        type="text"
                        value={productEditForm.title}
                        onChange={(e) =>
                          setProductEditForm({ ...productEditForm, title: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Primary Image URL
                      <input
                        type="url"
                        value={productEditForm.image_url}
                        onChange={(e) =>
                          setProductEditForm({ ...productEditForm, image_url: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <label>
                    Description
                    <input
                      type="text"
                      value={productEditForm.description}
                      onChange={(e) =>
                        setProductEditForm({ ...productEditForm, description: e.target.value })
                      }
                    />
                  </label>
                  <label className="checkbox-inline">
                    <input
                      type="checkbox"
                      checked={productEditForm.is_active}
                      onChange={(e) =>
                        setProductEditForm({ ...productEditForm, is_active: e.target.checked })
                      }
                    />
                    Visible in Storefront (Active)
                  </label>
                  <div className="topbar-actions">
                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => handleSaveProductEdit(prod.id)}
                    >
                      Save Changes
                    </button>
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() => setEditingProductId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="order-items-box">
                {(prod.variants || []).map((v) => (
                  <div key={v.id} className="order-line-item">
                    <span>
                      {v.variant_label} ({v.sku}) — ₹{Number(v.price).toFixed(0)}
                    </span>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <input
                        type="number"
                        min="0"
                        style={{ width: '72px', padding: '4px 6px' }}
                        value={stockEdits[v.id] ?? v.stock_qty}
                        onChange={(e) =>
                          setStockEdits((prev) => ({ ...prev, [v.id]: e.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() => handleUpdateStock(v.id)}
                      >
                        Save Stock
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="admin-card">
        <h3>Recent Orders & Dispatch</h3>
        {loadingOrders ? (
          <p className="status-text">Loading store orders...</p>
        ) : adminOrders.length === 0 ? (
          <p className="status-text">No orders in database yet.</p>
        ) : (
          <div className="orders-list">
            {adminOrders.map((ord) => {
              const edit = orderEdits[ord.id] || {
                order_status: ord.order_status,
                tracking_awb: ord.tracking_awb || '',
                courier_name: ord.courier_name || ''
              };
              return (
                <div key={ord.id} className="order-card">
                  <div className="order-card-top">
                    <div>
                      <strong>{ord.order_number}</strong> · {ord.shipping_name} ({ord.shipping_phone})
                      <div className="sub-meta">
                        {ord.shipping_address} · Payment: {ord.payment_status || 'none'} ({ord.txnid || '-'})
                      </div>
                    </div>
                    <strong>₹{Number(ord.total_amount).toFixed(2)}</strong>
                  </div>

                  <div className="admin-order-controls">
                    <select
                      value={edit.order_status}
                      onChange={(e) =>
                        setOrderEdits((prev) => ({
                          ...prev,
                          [ord.id]: { ...edit, order_status: e.target.value }
                        }))
                      }
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      placeholder="Courier (e.g. Delhivery / IndiaPost)"
                      value={edit.courier_name}
                      onChange={(e) =>
                        setOrderEdits((prev) => ({
                          ...prev,
                          [ord.id]: { ...edit, courier_name: e.target.value }
                        }))
                      }
                    />

                    <input
                      type="text"
                      placeholder="Tracking / AWB Number"
                      value={edit.tracking_awb}
                      onChange={(e) =>
                        setOrderEdits((prev) => ({
                          ...prev,
                          [ord.id]: { ...edit, tracking_awb: e.target.value }
                        }))
                      }
                    />

                    <button
                      type="button"
                      className="primary-btn"
                      onClick={() => handleSaveOrderStatus(ord.id)}
                    >
                      Update Order
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}