import { useEffect, useState, useCallback } from 'react';
import { apiRequest } from '../api';
import { buildCustomerHeaders } from '../storage';

export default function ShopPage({
  testUserId,
  onCartUpdated,
  onOpenDetail
}) {
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [localSearch, setLocalSearch] = useState('');
  const [priceRange, setPriceRange] = useState('all'); // 'all' | 'under-500' | '500-1000' | '1000-2000' | 'above-2000'
  const [sortBy, setSortBy] = useState('featured'); // 'featured' | 'price_asc' | 'price_desc'

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [activeProduct, setActiveProduct] = useState(null);
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [addQty, setAddQty] = useState(1);

  useEffect(() => {
    apiRequest('/products/categories')
      .then(setCategories)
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
      const data = await apiRequest(`/products${qs}`);
      setProducts(data);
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
      const detail = await apiRequest(`/products/${product.slug}`);
      setActiveProduct(detail);
      const firstInStock =
        detail.variants?.find((v) => Number(v.stock_qty) > 0) || detail.variants?.[0];
      setSelectedVariantId(firstInStock ? firstInStock.id : null);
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
        body: JSON.stringify({ variant_id: selectedVariantId, quantity: Number(addQty) })
      });
      onCartUpdated(updated, { openDrawer: true });
      setActiveProduct(null);
    } catch (err) {
      alert(err.message);
    }
  }

  // Filter by selected price slab and sort
  const filteredProducts = [...products]
    .filter((prod) => {
      const price = Number(prod.base_price || 0);
      if (priceRange === 'under-500') return price < 500;
      if (priceRange === '500-1000') return price >= 500 && price <= 1000;
      if (priceRange === '1000-2000') return price > 1000 && price <= 2000;
      if (priceRange === 'above-2000') return price > 2000;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'price_asc') return Number(a.base_price) - Number(b.base_price);
      if (sortBy === 'price_desc') return Number(b.base_price) - Number(a.base_price);
      return 0;
    });

  const chosenVariant = activeProduct?.variants?.find((v) => v.id === Number(selectedVariantId));

  return (
    <>
      <nav className="category-bar shop-filter-bar">
        {/* Left: Category Filter Pills */}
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

        {/* Right: Price Filter, Price Sort & Search Bar */}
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
            {filteredProducts.map((prod) => (
              <article key={prod.id} className="product-card">
                <div
                  className="img-frame"
                  style={{ cursor: 'pointer' }}
                  onClick={() => onOpenDetail && onOpenDetail(prod.slug)}
                >
                  <img
                    src={prod.primary_image || 'https://placehold.co/600x450?text=Subh+Collection'}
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
                  <p className="desc">{prod.description}</p>
                  <div className="price-row">
                    <span className="price">₹{Number(prod.base_price).toFixed(0)}</span>
                    <span className="stock">
                      {Number(prod.total_stock) > 0
                        ? `${prod.total_stock} left`
                        : 'Out of stock'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="primary-btn"
                    disabled={Number(prod.total_stock) <= 0}
                    onClick={() => openProductModal(prod)}
                  >
                    {Number(prod.total_stock) > 0 ? 'Select Variant' : 'Sold Out'}
                  </button>
                </div>
              </article>
            ))}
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
                {activeProduct.variants?.map((v) => (
                  <button
                    type="button"
                    key={v.id}
                    disabled={Number(v.stock_qty) <= 0}
                    className={selectedVariantId === v.id ? 'variant-chip active' : 'variant-chip'}
                    onClick={() => {
                      setSelectedVariantId(v.id);
                      setAddQty(1);
                    }}
                  >
                    <span>{v.variant_label}</span>
                    <strong>₹{Number(v.price).toFixed(0)}</strong>
                    <small>{Number(v.stock_qty) > 0 ? `${v.stock_qty} left` : 'Out'}</small>
                  </button>
                ))}
              </div>

              {chosenVariant && (
                <div className="qty-row">
                  <label>
                    Quantity:
                    <input
                      type="number"
                      min="1"
                      max={chosenVariant.stock_qty}
                      value={addQty}
                      onChange={(e) => setAddQty(e.target.value)}
                    />
                  </label>
                  <span className="sku-tag">SKU: {chosenVariant.sku}</span>
                </div>
              )}

              <button
                type="submit"
                className="primary-btn full"
                disabled={!chosenVariant || Number(chosenVariant.stock_qty) <= 0}
              >
                Add to Cart · ₹
                {chosenVariant
                  ? (Number(chosenVariant.price) * Number(addQty || 1)).toFixed(2)
                  : '0.00'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}