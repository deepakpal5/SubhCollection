import { useEffect, useState, useCallback } from 'react';
import { apiRequest } from '../api';
import { buildAdminHeaders, safeReadStorage } from '../storage';

const EMPTY_VARIANT = () => ({
  sku: '',
  variant_label: '',
  color: '',
  price: '',
  sale_price: '',
  stock_qty: '10',
  weight_grams: '250'
});

const CATEGORY_SLUG_TO_ID = {
  'kanha-ji-poshak': 1,
  'shringar-accessories': 2,
  'kids-ethnic-wear': 3,
  'home-mandir-decor': 4
};

const ORDER_STATUSES = [
  'pending_payment',
  'paid',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'refunded'
];

function ensureSubhImageUrl(rawUrl, categorySlug = 'products') {
  const val = String(rawUrl || '').trim();
  if (!val) return '';
  if (/^https?:\/\/(www\.)?subhcollection\.com\/images\//i.test(val)) return val;
  const match = val.match(/\/images\/(.+)$/i);
  if (match && match[1]) {
    return `https://subhcollection.com/images/${match[1].replace(/^\/+/, '')}`;
  }
  if (!/^https?:\/\//i.test(val)) {
    return `https://subhcollection.com/images/${categorySlug}/${val.replace(/^\/+/, '')}`;
  }
  return val;
}

export default function AdminPage({ currentUser }) {
  const isAdmin = String(currentUser?.role || '').toLowerCase() === 'admin';

  const [activeTab, setActiveTab] = useState('orders');
  const [adminOrders, setAdminOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [adminError, setAdminError] = useState('');
  const [adminSuccess, setAdminSuccess] = useState('');
  const [creatingProduct, setCreatingProduct] = useState(false);

  const [uploadingImage, setUploadingImage] = useState(false);
  const [adminProducts, setAdminProducts] = useState([]);
  const [stockEdits, setStockEdits] = useState({});

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [productSearch, setProductSearch] = useState('');

  const [editingProductId, setEditingProductId] = useState(null);
  const [productEditForm, setProductEditForm] = useState({
    title: '',
    short_description: '',
    description: '',
    sale_price: '',
    care_instructions: '',
    image_url: '',
    is_active: true
  });

  const [isTestAdmin] = useState(() => safeReadStorage('subh_test_admin') === '1');
  const [orderEdits, setOrderEdits] = useState({});

  const [newProduct, setNewProduct] = useState({
    category_slug: 'kanha-ji-poshak',
    title: '',
    short_description: '',
    description: '',
    sale_price: '',
    care_instructions: 'Gentle hand wash or dry clean only.',
    is_fragile: false,
    is_returnable: true,
    image_url: '',
    images: [],
    variants: [EMPTY_VARIANT()]
  });

  const loadAdminOrders = useCallback(async () => {
    setLoadingOrders(true);
    setAdminError('');
    try {
      const data = await apiRequest('/admin/orders', {
        headers: buildAdminHeaders(isTestAdmin)
      });
      const list = Array.isArray(data) ? data : data?.orders || [];
      setAdminOrders(list);
      const nextEdits = {};
      list.forEach((o) => {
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
    setAdminError('');
    try {
      const data = await apiRequest('/admin/products', {
        headers: buildAdminHeaders(isTestAdmin)
      });
      const list = Array.isArray(data)
        ? data
        : data?.products || data?.items || data?.rows || [];
      setAdminProducts(list);

      const nextStocks = {};
      list.forEach((p) => {
        if (Array.isArray(p.variants) && p.variants.length > 0) {
          p.variants.forEach((v) => {
            nextStocks[v.id] = v.stock_qty;
          });
        } else {
          nextStocks[p.id] = p.stock_qty ?? p.stock ?? 0;
        }
      });
      setStockEdits(nextStocks);
    } catch (err) {
      setAdminError(err.message);
    }
  }, [isTestAdmin]);

  useEffect(() => {
    loadAdminOrders();
    loadAdminProducts();
  }, [loadAdminOrders, loadAdminProducts]);

  async function handleImageFileChange(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    setUploadingImage(true);
    setAdminError('');
    setAdminSuccess('');

    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const baseHeaders = { ...buildAdminHeaders(isTestAdmin) };
      delete baseHeaders['Content-Type'];
      delete baseHeaders['content-type'];

      const uploadedUrls = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append('image', file);
        formData.append('category', newProduct.category_slug || 'products');

        const res = await fetch(`${apiUrl}/admin/upload-image`, {
          method: 'POST',
          headers: baseHeaders,
          body: formData
        });

        const rawText = await res.text();
        let json = {};
        try {
          json = rawText ? JSON.parse(rawText) : {};
        } catch {
          throw new Error(`Upload returned non-JSON (HTTP ${res.status})`);
        }

        if (!res.ok || json.success === false) {
          throw new Error(json.message || `Upload failed (HTTP ${res.status})`);
        }

        const rawUrl =
          json.data?.url ||
          json.data?.image_url ||
          (Array.isArray(json.data?.urls) ? json.data.urls[0] : '') ||
          json.url ||
          json.image_url ||
          '';

        const url = ensureSubhImageUrl(rawUrl, newProduct.category_slug);
        if (!url) {
          throw new Error('Server upload succeeded but returned no image URL.');
        }
        uploadedUrls.push(url);
      }

      setNewProduct((prev) => {
        const existing = Array.isArray(prev.images) ? prev.images : [];
        const merged = Array.from(
          new Set([
            ...(prev.image_url
              ? [ensureSubhImageUrl(prev.image_url, prev.category_slug)]
              : []),
            ...existing,
            ...uploadedUrls
          ])
        );
        return {
          ...prev,
          image_url: merged[0] || prev.image_url,
          images: merged
        };
      });

      setAdminSuccess(
        `Uploaded ${uploadedUrls.length} image${uploadedUrls.length > 1 ? 's' : ''} to subhcollection.com/images.`
      );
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
      short_description: prod.short_description || '',
      description: prod.description || '',
      sale_price:
        prod.sale_price !== null && prod.sale_price !== undefined ? String(prod.sale_price) : '',
      care_instructions: prod.care_instructions || '',
      image_url: prod.primary_image || '',
      is_active: Number(prod.is_active) === 1
    });
  }

  async function handleSaveProductEdit(productId) {
    setAdminError('');
    setAdminSuccess('');

    // Ensure edited sale price is not greater than existing MRP
    const targetProduct = adminProducts.find((p) => p.id === productId);
    const existingMrp = Number(targetProduct?.mrp ?? targetProduct?.price ?? 0);

    if (productEditForm.sale_price !== '') {
      const editSaleNum = Number(productEditForm.sale_price);
      if (!Number.isFinite(editSaleNum) || editSaleNum < 0) {
        setAdminError('Sale price must be a valid non-negative number.');
        return;
      }
      if (existingMrp > 0 && editSaleNum > existingMrp) {
        setAdminError(
          `Sale price (₹${editSaleNum}) cannot be greater than MRP (₹${existingMrp}).`
        );
        return;
      }
    }

    try {
      await apiRequest(`/admin/products/${productId}`, {
        method: 'PATCH',
        headers: buildAdminHeaders(isTestAdmin),
        body: JSON.stringify({
          ...productEditForm,
          image_url: ensureSubhImageUrl(productEditForm.image_url, 'products'),
          sale_price:
            productEditForm.sale_price !== '' ? Number(productEditForm.sale_price) : null
        })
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
      // 1. Require at least 1 variant when adding a new product
      if (!Array.isArray(newProduct.variants) || newProduct.variants.length === 0) {
        setAdminError('Please add at least 1 variant with MRP before publishing a product.');
        setCreatingProduct(false);
        return;
      }

      const productSaleNum =
        newProduct.sale_price !== '' && newProduct.sale_price !== undefined
          ? Number(newProduct.sale_price)
          : null;

      if (productSaleNum !== null && (!Number.isFinite(productSaleNum) || productSaleNum < 0)) {
        setAdminError('Sale price must be a valid non-negative number.');
        setCreatingProduct(false);
        return;
      }

      // 2. Validate every variant has SKU, label, and valid MRP > 0, and sale price <= MRP
      for (let i = 0; i < newProduct.variants.length; i += 1) {
        const v = newProduct.variants[i];
        const label = v.variant_label?.trim() || `Variant ${i + 1}`;
        const sku = v.sku?.trim() || '';
        const mrpRaw = v.price;
        const mrpNum = Number(mrpRaw);

        if (!sku) {
          setAdminError(`Please enter a SKU for ${label}.`);
          setCreatingProduct(false);
          return;
        }

        if (!v.variant_label?.trim()) {
          setAdminError(`Please enter a variant label for Variant ${i + 1}.`);
          setCreatingProduct(false);
          return;
        }

        if (
          mrpRaw === '' ||
          mrpRaw === null ||
          mrpRaw === undefined ||
          !Number.isFinite(mrpNum) ||
          mrpNum <= 0
        ) {
          setAdminError(`MRP is required and must be greater than ₹0 for ${label}.`);
          setCreatingProduct(false);
          return;
        }

        if (productSaleNum !== null && productSaleNum > mrpNum) {
          setAdminError(
            `Sale price (₹${productSaleNum}) cannot be greater than MRP (₹${mrpNum}) for ${label}.`
          );
          setCreatingProduct(false);
          return;
        }

        if (v.sale_price !== '' && v.sale_price !== undefined) {
          const varSaleNum = Number(v.sale_price);
          if (!Number.isFinite(varSaleNum) || varSaleNum < 0) {
            setAdminError(`Invalid sale price for ${label}.`);
            setCreatingProduct(false);
            return;
          }
          if (varSaleNum > mrpNum) {
            setAdminError(
              `Variant sale price (₹${varSaleNum}) cannot be greater than its MRP (₹${mrpNum}) for ${label}.`
            );
            setCreatingProduct(false);
            return;
          }
        }
      }

      const cleanedVariants = newProduct.variants.map((v, idx) => {
        const mrp = Number(v.price);
        const vSale =
          v.sale_price !== '' && v.sale_price !== undefined
            ? Number(v.sale_price)
            : newProduct.sale_price !== ''
              ? Number(newProduct.sale_price)
              : null;
        return {
          id: Date.now() + idx,
          sku: v.sku.trim(),
          variant_label: v.variant_label.trim(),
          color: v.color.trim() || null,
          price: vSale && vSale > 0 ? vSale : mrp,
          mrp_price: mrp,
          sale_price: vSale && vSale > 0 ? vSale : null,
          stock_qty: Number(v.stock_qty || 0),
          weight_grams: Number(v.weight_grams || 250)
        };
      });

      const manualUrl = ensureSubhImageUrl(newProduct.image_url, newProduct.category_slug);
      const allImages = Array.from(
        new Set([
          ...(manualUrl ? [manualUrl] : []),
          ...(newProduct.images || []).map((u) =>
            ensureSubhImageUrl(u, newProduct.category_slug)
          )
        ])
      ).filter(Boolean);

      const firstMrp = Number(newProduct.variants[0]?.price ?? 0);
      const topSalePrice =
        newProduct.sale_price !== '' && Number(newProduct.sale_price) > 0
          ? Number(newProduct.sale_price)
          : cleanedVariants[0]?.sale_price || null;
      const totalStock = cleanedVariants.reduce((sum, v) => sum + Number(v.stock_qty || 0), 0);
      const avgWeight = cleanedVariants[0]?.weight_grams ?? 250;
      const resolvedCategoryId = CATEGORY_SLUG_TO_ID[newProduct.category_slug] || null;

      const created = await apiRequest('/admin/products', {
        method: 'POST',
        headers: buildAdminHeaders(isTestAdmin),
        body: JSON.stringify({
          category_id: resolvedCategoryId,
          category_slug: newProduct.category_slug,
          title: newProduct.title.trim(),
          short_description: newProduct.short_description.trim() || null,
          description: newProduct.description.trim() || null,
          price: firstMrp,
          sale_price: topSalePrice,
          stock_qty: totalStock,
          weight_grams: avgWeight,
          variants_json: JSON.stringify(cleanedVariants),
          images_json: JSON.stringify(allImages),
          image_url: allImages[0] || null,
          specs_json: JSON.stringify({
            care_instructions: newProduct.care_instructions.trim() || '',
            is_returnable: Boolean(newProduct.is_returnable)
          }),
          is_fragile: newProduct.is_fragile ? 1 : 0,
          is_featured: 0
        })
      });

      setAdminSuccess(
        `Created "${created.title}" (ID #${created.id}, ₹${topSalePrice || firstMrp}).`
      );
      setNewProduct({
        category_slug: newProduct.category_slug,
        title: '',
        short_description: '',
        description: '',
        sale_price: '',
        care_instructions: 'Gentle hand wash or dry clean only.',
        is_fragile: false,
        is_returnable: true,
        image_url: '',
        images: [],
        variants: [EMPTY_VARIANT()]
      });

      try {
        await loadAdminProducts();
      } catch (refreshErr) {
        setAdminError(`Product saved, but refreshing list failed: ${refreshErr.message}`);
      }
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

  const totalRevenue = adminOrders
    .filter((o) => !['cancelled', 'refunded'].includes(o.order_status))
    .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

  const activeOrdersCount = adminOrders.filter(
    (o) => !['delivered', 'cancelled', 'refunded'].includes(o.order_status)
  ).length;

  const totalStockUnits = adminProducts.reduce((sum, p) => {
    if (Array.isArray(p.variants) && p.variants.length > 0) {
      return (
        sum +
        p.variants.reduce((vs, v) => vs + Number(v.stock_qty ?? v.stock ?? 0), 0)
      );
    }
    const directStock = p.total_stock ?? p.stock_qty ?? p.stock ?? 0;
    return sum + Number(directStock);
  }, 0);

  const filteredOrders = adminOrders.filter((ord) => {
    const matchesStatus =
      orderStatusFilter === 'ALL' || ord.order_status === orderStatusFilter;
    const q = orderSearch.trim().toLowerCase();
    if (!q) return matchesStatus;
    return (
      String(ord.order_number || '').toLowerCase().includes(q) ||
      String(ord.shipping_name || '').toLowerCase().includes(q) ||
      String(ord.shipping_phone || '').toLowerCase().includes(q) ||
      String(ord.tracking_awb || '').toLowerCase().includes(q)
    );
  });

  const filteredProducts = adminProducts.filter((prod) => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(prod.title || '').toLowerCase().includes(q) ||
      String(prod.category_name || '').toLowerCase().includes(q) ||
      (prod.variants || []).some((v) => String(v.sku || '').toLowerCase().includes(q))
    );
  });

  const maxVariantMrp = Math.max(
    0,
    ...newProduct.variants.map((v) => Number(v.price) || 0)
  );

  return (
    <main className="catalog-main admin-shell">
      <section className="subh-kpi-grid">
        <div className="subh-kpi-card">
          <span className="sub-meta">Gross Revenue</span>
          <strong>₹{totalRevenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong>
          <small className="sub-meta">Active &amp; completed orders</small>
        </div>

        <div className="subh-kpi-card">
          <span className="sub-meta">Total Orders</span>
          <strong>
            {adminOrders.length}{' '}
            <span className="subh-kpi-pill">{activeOrdersCount} active</span>
          </strong>
          <small className="sub-meta">Fulfillment &amp; dispatch queue</small>
        </div>

        <div className="subh-kpi-card">
          <span className="sub-meta">Catalog Products</span>
          <strong>{adminProducts.length}</strong>
          <small className="sub-meta">Poshak, Shringar, Kids &amp; Decor</small>
        </div>

        <div className="subh-kpi-card">
          <span className="sub-meta">Total Stock Units</span>
          <strong>{totalStockUnits}</strong>
          <small className="sub-meta">Across all size &amp; set variants</small>
        </div>
      </section>

      <div className="subh-admin-tabs">
        <button
          type="button"
          className={`cat-pill ${activeTab === 'orders' ? 'active' : ''}`}
          onClick={() => setActiveTab('orders')}
        >
          Orders &amp; Dispatch ({adminOrders.length})
        </button>
        <button
          type="button"
          className={`cat-pill ${activeTab === 'products' ? 'active' : ''}`}
          onClick={() => setActiveTab('products')}
        >
          Products &amp; Stock ({adminProducts.length})
        </button>
      </div>

      {adminError && (
        <div className="error-box" style={{ marginBottom: '12px' }}>
          {adminError}
        </div>
      )}
      {adminSuccess && (
        <div className="success-box" style={{ marginBottom: '12px' }}>
          {adminSuccess}
        </div>
      )}

      {activeTab === 'orders' && (
        <section className="admin-card">
          <div className="orders-header" style={{ marginBottom: '14px' }}>
            <div>
              <h3>Recent Orders &amp; Dispatch</h3>
              <p className="sub-meta">Update order stage, courier partner, and tracking AWB.</p>
            </div>

            <div className="topbar-actions">
              <input
                type="search"
                className="filter-select"
                placeholder="Search order #, customer, phone, AWB..."
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
              />
              <select
                className="filter-select"
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingOrders ? (
            <p className="status-text">Loading store orders...</p>
          ) : filteredOrders.length === 0 ? (
            <p className="status-text">No matching orders found.</p>
          ) : (
            <div className="orders-list">
              {filteredOrders.map((ord) => {
                const edit = orderEdits[ord.id] || {
                  order_status: ord.order_status,
                  tracking_awb: ord.tracking_awb || '',
                  courier_name: ord.courier_name || ''
                };
                return (
                  <div key={ord.id} className="order-card">
                    <div className="order-card-top">
                      <div>
                        <strong>{ord.order_number}</strong> · {ord.shipping_name} (
                        {ord.shipping_phone})
                        <div className="sub-meta">
                          {ord.shipping_address} · Payment:{' '}
                          <strong>{ord.payment_status || 'none'}</strong> ({ord.txnid || '-'})
                        </div>
                      </div>
                      <div className="order-badges">
                        <span className={`status-pill ${ord.order_status}`}>
                          {String(ord.order_status || '').replace('_', ' ')}
                        </span>
                        <strong>₹{Number(ord.total_amount).toFixed(2)}</strong>
                      </div>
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
      )}

      {activeTab === 'products' && (
        <div className="subh-admin-split">
          <section className="admin-card subh-admin-form-col">
            <h3>Add New Product &amp; Variants</h3>
            <form onSubmit={handleCreateProduct} className="admin-form">
              <div className="form-grid-2">
                <label>
                  Category
                  <select
                    value={newProduct.category_slug}
                    onChange={(e) =>
                      setNewProduct({ ...newProduct, category_slug: e.target.value })
                    }
                  >
                    <option value="kanha-ji-poshak">Kanha Ji Poshak</option>
                    <option value="shringar-accessories">Shringar &amp; Accessories</option>
                    <option value="kids-ethnic-wear">Kids Ethnic Wear</option>
                    <option value="home-mandir-decor">Home &amp; Mandir Decor</option>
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

              <div className="form-grid-2">
                <label>
                  Short Description (Card Highlights)
                  <input
                    type="text"
                    placeholder="e.g., Handcrafted Zari Border Velvet Poshak with Pagri"
                    value={newProduct.short_description}
                    onChange={(e) =>
                      setNewProduct({ ...newProduct, short_description: e.target.value })
                    }
                  />
                </label>

                
              </div>

              <label>
                Full Description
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
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    multiple
                    disabled={uploadingImage}
                    onChange={handleImageFileChange}
                  />
                  {uploadingImage && (
                    <small className="sub-meta">Uploading image to subhcollection.com...</small>
                  )}
                  <input
                    type="url"
                    placeholder="https://subhcollection.com/images/..."
                    value={newProduct.image_url}
                    onChange={(e) => setNewProduct({ ...newProduct, image_url: e.target.value })}
                  />
                </label>
              </div>

              {newProduct.image_url && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '10px',
                    borderRadius: '10px',
                    background: '#fdf8f0',
                    border: '1px solid #ead8be'
                  }}
                >
                  <img
                    src={ensureSubhImageUrl(newProduct.image_url, newProduct.category_slug)}
                    alt="Uploaded product preview"
                    style={{
                      width: '64px',
                      height: '64px',
                      objectFit: 'cover',
                      borderRadius: '8px',
                      border: '1px solid #ead8be'
                    }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: '0.82rem', display: 'block' }}>
                      Primary Image Ready ({(newProduct.images || []).length || 1} total)
                    </strong>
                    <small
                      className="sub-meta"
                      style={{ display: 'block', overflowWrap: 'anywhere' }}
                    >
                      {ensureSubhImageUrl(newProduct.image_url, newProduct.category_slug)}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="remove-link"
                    onClick={() =>
                      setNewProduct((prev) => ({ ...prev, image_url: '', images: [] }))
                    }
                  >
                    Clear
                  </button>
                </div>
              )}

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
                    onChange={(e) =>
                      setNewProduct({ ...newProduct, is_returnable: e.target.checked })
                    }
                  />
                  Eligible for return/exchange
                </label>
              </div>

              <div className="variants-editor">
                <div className="variants-head">
                  <strong>Variants (At least 1 required · MRP mandatory)</strong>
                  <button type="button" className="ghost-btn" onClick={addVariantRow}>
                    + Add Variant
                  </button>
                </div>

                {newProduct.variants.map((v, idx) => {
                  const rowMrp = Number(v.price) || 0;
                  return (
                    <div key={idx} className="variant-row-grid">
                      <label
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 600
                        }}
                      >
                        SKU *
                        <input
                          type="text"
                          required
                          placeholder="SKU (e.g. SUBH-S3)"
                          value={v.sku}
                          onChange={(e) => updateVariantField(idx, 'sku', e.target.value)}
                        />
                      </label>
                      <label
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 600
                        }}
                      >
                        Variant Label *
                        <input
                          type="text"
                          required
                          placeholder="Label (e.g. Size 3 / 2-3 Yrs)"
                          value={v.variant_label}
                          onChange={(e) =>
                            updateVariantField(idx, 'variant_label', e.target.value)
                          }
                        />
                      </label>
                      <label
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 600
                        }}
                      >
                        Color
                        <input
                          type="text"
                          placeholder="Color"
                          value={v.color}
                          onChange={(e) => updateVariantField(idx, 'color', e.target.value)}
                        />
                      </label>
                      <label
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 600
                        }}
                      >
                        MRP ₹ *
                        <input
                          type="number"
                          step="0.01"
                          min="1"
                          required
                          placeholder="MRP ₹"
                          value={v.price}
                          onChange={(e) => updateVariantField(idx, 'price', e.target.value)}
                        />
                      </label>
                      <label
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 600
                        }}
                      >
                        Sale ₹ (≤ MRP)
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max={rowMrp > 0 ? rowMrp : undefined}
                          placeholder="Sale ₹"
                          value={v.sale_price}
                          onChange={(e) => updateVariantField(idx, 'sale_price', e.target.value)}
                        />
                      </label>
                      <label
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 600
                        }}
                      >
                        Stock
                        <input
                          type="number"
                          min="0"
                          required
                          placeholder="Stock"
                          value={v.stock_qty}
                          onChange={(e) => updateVariantField(idx, 'stock_qty', e.target.value)}
                        />
                      </label>
                      <label
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 600
                        }}
                      >
                        Weight (gm)
                        <input
                          type="number"
                          min="1"
                          placeholder="gm"
                          value={v.weight_grams}
                          onChange={(e) => updateVariantField(idx, 'weight_grams', e.target.value)}
                        />
                      </label>
                      {newProduct.variants.length > 1 && (
                        <button
                          type="button"
                          className="remove-link"
                          style={{ alignSelf: 'flex-end', marginBottom: '6px' }}
                          onClick={() => removeVariantRow(idx)}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="submit"
                className="primary-btn"
                disabled={creatingProduct || uploadingImage}
              >
                {creatingProduct
                  ? 'Saving Product...'
                  : uploadingImage
                    ? 'Uploading Image...'
                    : 'Publish Product'}
              </button>
            </form>
          </section>

          <section className="admin-card subh-admin-list-col">
            <div className="orders-header" style={{ marginBottom: '12px' }}>
              <h3>Catalog &amp; Live Stock ({filteredProducts.length})</h3>
              <input
                type="search"
                className="filter-select"
                placeholder="Filter title, category, SKU..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
              />
            </div>

            <div className="orders-list subh-scroll-list">
              {filteredProducts.map((prod) => {
                const prodMrp = Number(prod.mrp ?? prod.price ?? 0);
                return (
                  <div key={prod.id} className="order-card">
                    <div className="order-card-top">
                      <div>
                        <strong>{prod.title}</strong> ·{' '}
                        <span className="cat-label">{prod.category_name}</span>
                        {Number(prod.is_active) === 0 && (
                          <span className="default-badge" style={{ marginLeft: '8px' }}>
                            HIDDEN
                          </span>
                        )}
                        {prod.short_description && (
                          <div className="sub-meta">{prod.short_description}</div>
                        )}
                      </div>
                      <div className="topbar-actions">
                        <span>
                          Sale: ₹{Number(prod.sale_price ?? prod.price ?? 0).toFixed(0)}
                          {prod.sale_price && Number(prod.sale_price) < prodMrp
                            ? ` (MRP ₹${prodMrp.toFixed(0)})`
                            : ''}
                        </span>
                        <button
                          type="button"
                          className="ghost-btn"
                          onClick={() => startEditingProduct(prod)}
                        >
                          Edit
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
                            Sale Price ₹ (MRP ₹{prodMrp.toFixed(0)})
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max={prodMrp > 0 ? prodMrp : undefined}
                              value={productEditForm.sale_price}
                              onChange={(e) =>
                                setProductEditForm({
                                  ...productEditForm,
                                  sale_price: e.target.value
                                })
                              }
                            />
                          </label>
                        </div>
                        <div className="form-grid-2">
                          <label>
                            Short Description
                            <input
                              type="text"
                              value={productEditForm.short_description}
                              onChange={(e) =>
                                setProductEditForm({
                                  ...productEditForm,
                                  short_description: e.target.value
                                })
                              }
                            />
                          </label>
                          <label>
                            Primary Image URL
                            <input
                              type="url"
                              value={productEditForm.image_url}
                              onChange={(e) =>
                                setProductEditForm({
                                  ...productEditForm,
                                  image_url: e.target.value
                                })
                              }
                            />
                          </label>
                        </div>
                        <label>
                          Full Description
                          <input
                            type="text"
                            value={productEditForm.description}
                            onChange={(e) =>
                              setProductEditForm({
                                ...productEditForm,
                                description: e.target.value
                              })
                            }
                          />
                        </label>
                        <label className="checkbox-inline">
                          <input
                            type="checkbox"
                            checked={productEditForm.is_active}
                            onChange={(e) =>
                              setProductEditForm({
                                ...productEditForm,
                                is_active: e.target.checked
                              })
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
                );
              })}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}