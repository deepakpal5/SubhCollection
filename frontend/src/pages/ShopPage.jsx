import { useEffect, useState, useCallback } from 'react';
import { apiRequest } from '../api';
import { buildCustomerHeaders } from '../storage';
import Toast from '../components/Toast';
function toValidNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function resolveItemPricing(variant) {
  const mrp =
    toValidNumber(variant?.mrp_price) ??
    toValidNumber(variant?.mrp) ??
    toValidNumber(variant?.price) ??
    0;

  const rawSale = toValidNumber(variant?.sale_price);

  const hasSalePrice = rawSale !== null && rawSale > 0;
  const effectivePrice = hasSalePrice ? rawSale : mrp;
  const hasDiscount = mrp > 0 && hasSalePrice && rawSale < mrp;
  const discountPercent = hasDiscount ? Math.round(((mrp - rawSale) / mrp) * 100) : 0;

  return {
    mrp,
    salePrice: effectivePrice,
    hasDiscount,
    discountPercent
  };
}

function getVariantsList(product) {
 
  if (Array.isArray(product?.variants_json) && product.variants_json.length > 0) {
    return product.variants_json;
  }
  return [];
}

function getFirstVariant(product) {
  const list = getVariantsList(product);
  return list[0] || null;
}

function getProductImageUrl(product) {
  if (product?.primary_image) return product.primary_image;
  const firstImg = Array.isArray(product?.images) ? product.images[0] : null;
  if (typeof firstImg === 'string') return firstImg;
  return firstImg?.image_url || 'https://placehold.co/600x450?text=Subh+Collection';
}

export default function ShopPage({
  testUserId,
  onCartUpdated,
  onOpenDetail
}) {
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [localSearch, setLocalSearch] = useState('');
  const [priceRange, setPriceRange] = useState('all');
  const [sortBy, setSortBy] = useState('featured');

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [activeProduct, setActiveProduct] = useState(null);
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [addQty, setAddQty] = useState(1);

  useEffect(() => {
    apiRequest('/products/categories')
      .then((data) => {
        const list = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
        setCategories(list);
      })
      .catch((err) => console.error('Categories error:', err.message));
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams();
      if (selectedCategory) params.set('category', selectedCategory);
      if (localSearch.trim()) params.set('q', localSearch.trim());
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiRequest(`/products${qs}`);
      const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setProducts(list);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, localSearch]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  async function openProductModal(product) {
    setErrorMsg('');
    try {
      const res = await apiRequest(`/products/${product.slug}`);
      const rawDetail =
        res?.data && typeof res.data === 'object' && !Array.isArray(res.data) ? res.data : res;
      const variants = getVariantsList(rawDetail);
      const detail = { ...rawDetail, variants };
      setActiveProduct(detail);

      const firstInStock =
        variants.find((v) => Number(v.stock_qty ?? 0) > 0) || variants[0] || null;
      setSelectedVariantId(firstInStock ? Number(firstInStock.id) : null);
      setAddQty(1);
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  async function handleAddToCart(e) {
    e.preventDefault();
    if (!selectedVariantId) return;
    try {
      const updated = await apiRequest('/cart/items', {
        method: 'POST',
        headers: buildCustomerHeaders(testUserId),
        body: JSON.stringify({ variant_id: Number(selectedVariantId), quantity: Number(addQty) })
      });
      onCartUpdated(updated, { openDrawer: true });
      setActiveProduct(null);
    } catch (err) {


      Toast({ message: err.message, type: 'error', onClose: () => setErrorMsg('') });
     
    }
  }

  const filteredProducts = [...products]
    .filter((prod) => {
      const { salePrice } = resolveItemPricing(getFirstVariant(prod));
      if (priceRange === 'under-500') return salePrice < 500;
      if (priceRange === '500-1000') return salePrice >= 500 && salePrice <= 1000;
      if (priceRange === '1000-2000') return salePrice > 1000 && salePrice <= 2000;
      if (priceRange === 'above-2000') return salePrice > 2000;
      return true;
    })
    .sort((a, b) => {
      const priceA = resolveItemPricing(getFirstVariant(a)).salePrice;
      const priceB = resolveItemPricing(getFirstVariant(b)).salePrice;
      if (sortBy === 'price_asc') return priceA - priceB;
      if (sortBy === 'price_desc') return priceB - priceA;
      return 0;
    });

  const modalVariants = activeProduct ? getVariantsList(activeProduct) : [];
  const chosenVariant =
    modalVariants.find((v) => Number(v.id) === Number(selectedVariantId)) || null;
  const chosenPricing = chosenVariant ? resolveItemPricing(chosenVariant) : null;

  return (
    <>
      <nav className="category-bar shop-filter-bar">
        <div className="category-pills-group">
          <button
            type="button"
            className={!selectedCategory ? 'cat-pill active' : 'cat-pill'}
            onClick={() => setSelectedCategory('')}
          >
            All Collections
          </button>
          {categories.map((cat) => (
            <button
              type="button"
              key={cat.id}
              className={selectedCategory === cat.slug ? 'cat-pill active' : 'cat-pill'}
              onClick={() => setSelectedCategory(cat.slug)}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="shop-right-controls">
          <select
            className="filter-select compact-select"
            aria-label="Filter by price range"
            value={priceRange}
            onChange={(e) => setPriceRange(e.target.value)}
          >
            <option value="all">Price: All</option>
            <option value="under-500">Under ₹500</option>
            <option value="500-1000">₹500 – ₹1,000</option>
            <option value="1000-2000">₹1,000 – ₹2,000</option>
            <option value="above-2000">Above ₹2,000</option>
          </select>

          <select
            className="filter-select compact-select"
            aria-label="Sort by price"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="featured">Sort: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <div className="shop-search-box">
            <svg
              className="shop-search-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              placeholder="Search products..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
            />
          </div>
        </div>
      </nav>

      <main className="catalog-main">
        {errorMsg && <div className="error-box">{errorMsg}</div>}

        {loading ? (
          <p className="status-text">Loading products...</p>
        ) : filteredProducts.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 16px' }}>
            <p className="status-text">No products match your selected category, price, or search.</p>
            {(selectedCategory || priceRange !== 'all' || localSearch) && (
              <button
                type="button"
                className="ghost-btn"
                onClick={() => {
                  setSelectedCategory('');
                  setPriceRange('all');
                  setSortBy('featured');
                  setLocalSearch('');
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="product-grid">
            {filteredProducts.map((prod) => {
              const variants = getVariantsList(prod);
              const firstVariant = variants[0] || null;
              const pricing = resolveItemPricing(firstVariant);
              const stockCount = Number(
                prod.total_stock ??
                  variants.reduce((sum, v) => sum + Number(v.stock_qty ?? v.stock ?? 0), 0)
              );

              return (
                <article key={prod.id} className="product-card">
                  <div
                    className="img-frame"
                    style={{ cursor: 'pointer' }}
                    onClick={() => onOpenDetail && onOpenDetail(prod.slug)}
                  >
                    <img
                      src={getProductImageUrl(prod)}
                      alt={prod.title}
                      onError={(e) => {
                        e.currentTarget.src = 'https://placehold.co/600x450?text=Subh+Collection';
                      }}
                    />
                    {Number(prod.is_fragile) === 1 && (
                      <span className="badge fragile">Fragile Decor</span>
                    )}
                  </div>

                  <div className="card-body">
                    <h3
                      style={{ cursor: 'pointer' }}
                      onClick={() => onOpenDetail && onOpenDetail(prod.slug)}
                    >
                      {prod.title}
                    </h3>
                    <p className="desc">{prod.short_description || prod.description}</p>
                    <div className="price-row">
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flexWrap: 'wrap' }}>
                        <span className="price">₹{pricing.salePrice.toFixed(0)}</span>
                        {pricing.hasDiscount && (
                          <>
                            <span
                              className="sub-meta"
                              style={{ textDecoration: 'line-through', fontSize: '0.85rem' }}
                            >
                              MRP ₹{pricing.mrp.toFixed(0)}
                            </span>
                            <span
                              className="default-badge"
                              style={{ backgroundColor: '#dcfce7', color: '#166534', fontSize: '0.72rem' }}
                            >
                              {pricing.discountPercent}% OFF
                            </span>
                          </>
                        )}
                      </div>
                      <span className="stock">
                        {stockCount > 0 ? `${stockCount} left` : 'Out of stock'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="primary-btn"
                      disabled={stockCount <= 0}
                      onClick={() => openProductModal(prod)}
                    >
                      {stockCount > 0 ? 'Select Variant' : 'Sold Out'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {activeProduct && (
        <div className="modal-backdrop" onClick={() => setActiveProduct(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="close-x" onClick={() => setActiveProduct(null)}>
              ×
            </button>
            <span className="cat-label">{activeProduct.category_name}</span>
            <h2>{activeProduct.title}</h2>
            <p className="desc">{activeProduct.description}</p>
            {activeProduct.care_instructions && (
              <p className="care-note">
                <strong>Care:</strong> {activeProduct.care_instructions}
              </p>
            )}

            <form onSubmit={handleAddToCart}>
              <label className="field-label">Choose Variant (Size / Age / Set)</label>
              <div className="variant-list">
                {modalVariants.map((v, idx) => {
                  const vId = Number(v.id ?? idx + 1);
                  const vStock = Number(v.stock_qty ?? v.stock ?? 0);
                  const vPricing = resolveItemPricing(v);
                  const isSelected = Number(selectedVariantId) === vId;

                  return (
                    <button
                      type="button"
                      key={vId}
                      disabled={vStock <= 0}
                      className={isSelected ? 'variant-chip active' : 'variant-chip'}
                      onClick={() => {
                        setSelectedVariantId(vId);
                        setAddQty(1);
                      }}
                    >
                      <span>{v.variant_label || v.label || `Option ${idx + 1}`}</span>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '5px' }}>
                        <strong>₹{vPricing.salePrice.toFixed(0)}</strong>
                        {vPricing.hasDiscount && (
                          <small
                            className="sub-meta"
                            style={{ textDecoration: 'line-through', fontSize: '0.75rem' }}
                          >
                            ₹{vPricing.mrp.toFixed(0)}
                          </small>
                        )}
                      </div>
                      <small>{vStock > 0 ? `${vStock} left` : 'Out'}</small>
                    </button>
                  );
                })}
              </div>

              {chosenVariant && (
                <div className="qty-row">
                  <label>
                    Quantity:
                    <input
                      type="number"
                      min="1"
                      max={Number(chosenVariant.stock_qty ?? chosenVariant.stock ?? 1)}
                      value={addQty}
                      onChange={(e) => setAddQty(e.target.value)}
                    />
                  </label>
                  <span className="sku-tag">SKU: {chosenVariant.sku || activeProduct.sku}</span>
                </div>
              )}

              <button
                type="submit"
                className="primary-btn full"
                disabled={
                  !chosenVariant ||
                  Number(chosenVariant.stock_qty ?? chosenVariant.stock ?? 0) <= 0
                }
              >
                Add to Cart · ₹
                {chosenVariant && chosenPricing
                  ? (chosenPricing.salePrice * Number(addQty || 1)).toFixed(2)
                  : '0.00'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}