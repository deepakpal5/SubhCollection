import { useEffect, useState, useCallback } from 'react';
import { apiRequest } from '../api';
import { buildCustomerHeaders } from '../storage';
import Toast from '../components/Toast';

function toPositiveNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function resolvePricing(variant) {
  const mrp =
    toPositiveNumber(variant?.mrp_price) ??
    toPositiveNumber(variant?.mrp) ??
    toPositiveNumber(variant?.price) ??
    0;

  const sale = toPositiveNumber(variant?.sale_price);
  const hasDiscount = sale !== null && mrp > 0 && sale < mrp;
  const salePrice = sale !== null ? sale : mrp;
  const discountPercent = hasDiscount ? Math.round(((mrp - sale) / mrp) * 100) : 0;

  return {
    mrp,
    salePrice,
    hasDiscount,
    discountPercent
  };
}

function getProductVariants(detail) {
  if (Array.isArray(detail?.variants) && detail.variants.length > 0) {
    return detail.variants;
  }
  if (Array.isArray(detail?.variants_json) && detail.variants_json.length > 0) {
    return detail.variants_json;
  }
  return [];
}

function normalizeImageList(detail) {
  const raw = Array.isArray(detail?.images) ? detail.images : [];
  const urls = raw
    .map((img) => (typeof img === 'string' ? img : img?.image_url || img?.url || ''))
    .filter(Boolean);
  if (urls.length > 0) return urls;
  if (detail?.primary_image) return [detail.primary_image];
  return ['https://placehold.co/600x500?text=Subh+Collection'];
}

export default function ProductDetailPage({
  slug,
  testUserId,
  onBack,
  onCartUpdated,
  onBuyNow
}) {
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedImage, setSelectedImage] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState(null);

  const [reviews, setReviews] = useState([]);
  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
  }, []);

  const loadReviews = useCallback(() => {
    if (!slug) return;
    apiRequest(`/products/${slug}/reviews`)
      .then((res) => setReviews(Array.isArray(res) ? res : res?.data || []))
      .catch(() => setReviews([]));
  }, [slug]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setErrorMsg('');
    apiRequest(`/products/${slug}`)
      .then((res) => {
        const detail = res?.data || res;
        setProduct(detail);
        const imgs = normalizeImageList(detail);
        setSelectedImage(imgs[0] || 'https://placehold.co/600x500?text=Subh+Collection');
        const variants = getProductVariants(detail);
        const initialVariant =
          variants.find((v) => Number(v.stock_qty ?? 0) > 0) || variants[0] || null;
        setSelectedVariantId(initialVariant ? Number(initialVariant.id) : null);
        setQty(1);
      })
      .catch((err) => setErrorMsg(err.message))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <main className="catalog-main">
        <p className="status-text">Loading product details...</p>
      </main>
    );
  }

  if (errorMsg || !product) {
    return (
      <main className="catalog-main">
        <div className="error-box">{errorMsg || 'Product not found'}</div>
        <button type="button" className="ghost-btn" onClick={onBack}>
          ← Back to Shop
        </button>
      </main>
    );
  }

  const galleryImages = normalizeImageList(product);
  const variants = getProductVariants(product);
  const chosenVariant =
    variants.find((v) => Number(v.id) === Number(selectedVariantId)) || variants[0] || null;
  const outOfStock = !chosenVariant || Number(chosenVariant.stock_qty ?? 0) <= 0;
  const activePricing = resolvePricing(chosenVariant);
  const isReturnable =
    product?.specs?.is_returnable !== undefined
      ? Boolean(product.specs.is_returnable)
      : Number(product?.is_returnable ?? 1) === 1;

  async function handleSubmitReview(e) {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      await apiRequest(`/products/${slug}/reviews`, {
        method: 'POST',
        headers: buildCustomerHeaders(testUserId),
        body: JSON.stringify({ rating: Number(ratingInput), comment: commentInput })
      });
      setCommentInput('');
      showToast('Review submitted. Thank you!', 'success');
      loadReviews();
    } catch (err) {
      showToast(err.message || 'Could not submit review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  }

  async function addItemToCart({ openCheckout = false } = {}) {
    if (outOfStock || !chosenVariant) return;
    setAdding(true);
    try {
      const updated = await apiRequest('/cart/items', {
        method: 'POST',
        headers: buildCustomerHeaders(testUserId),
        body: JSON.stringify({ variant_id: Number(chosenVariant.id), quantity: Number(qty) })
      });
      if (openCheckout) {
        onCartUpdated(updated, { openDrawer: false });
        onBuyNow();
      } else {
        showToast('Added to cart.', 'success');
        onCartUpdated(updated, { openDrawer: true });
      }
    } catch (err) {
      showToast(err.message || 'Could not add item to cart.', 'error');
    } finally {
      setAdding(false);
    }
  }

  return (
    <main className="catalog-main">
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      <div className="breadcrumb-bar">
        <button type="button" className="ghost-btn" onClick={onBack}>
          ← Back to {product.category_name}
        </button>
      </div>

      <div className="pdp-grid">
        <div className="pdp-gallery">
          <div className="pdp-main-img">
            <img
              src={selectedImage}
              alt={product.title}
              onError={(e) => {
                e.currentTarget.src = 'https://placehold.co/600x500?text=Subh+Collection';
              }}
            />
          </div>
          {galleryImages.length > 1 && (
            <div className="pdp-thumbs">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  type="button"
                  key={`${imgUrl}-${idx}`}
                  className={selectedImage === imgUrl ? 'thumb-btn active' : 'thumb-btn'}
                  onClick={() => setSelectedImage(imgUrl)}
                >
                  <img src={imgUrl} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pdp-info-card">
          <span className="cat-label">{product.category_name}</span>
          <h1 className="pdp-title">{product.title}</h1>

          <div className="pdp-price-block">
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap' }}>
              <span className="pdp-price">₹{activePricing.salePrice.toFixed(2)}</span>
              {activePricing.hasDiscount && (
                <>
                  <span
                    className="sub-meta"
                    style={{ textDecoration: 'line-through', fontSize: '1rem' }}
                  >
                    MRP ₹{activePricing.mrp.toFixed(2)}
                  </span>
                  <span
                    className="default-badge"
                    style={{ backgroundColor: '#dcfce7', color: '#166534', fontWeight: 700 }}
                  >
                    {activePricing.discountPercent}% OFF
                  </span>
                </>
              )}
            </div>
            <span className="sub-meta">Inclusive of all taxes</span>
          </div>

          <p className="pdp-desc">{product.description}</p>

          <div className="pdp-badges">
            {Number(product.is_fragile) === 1 && (
              <span className="badge fragile">Fragile · Extra Cushion Packing</span>
            )}
            <span className="default-badge">
              {isReturnable ? '7-Day Easy Exchange' : 'Non-Returnable Item'}
            </span>
          </div>

          <label className="field-label">Select Size / Age / Set</label>
          <div className="variant-list">
            {variants.map((v) => {
              const vId = Number(v.id);
              const vPrice = resolvePricing(v);
              const inStock = Number(v.stock_qty ?? 0) > 0;
              return (
                <button
                  type="button"
                  key={vId}
                  disabled={!inStock}
                  className={
                    Number(chosenVariant?.id) === vId ? 'variant-chip active' : 'variant-chip'
                  }
                  onClick={() => {
                    setSelectedVariantId(vId);
                    setQty(1);
                  }}
                >
                  <span>{v.variant_label}</span>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                    <strong>₹{vPrice.salePrice.toFixed(0)}</strong>
                    {vPrice.hasDiscount && (
                      <small
                        className="sub-meta"
                        style={{ textDecoration: 'line-through', fontSize: '0.78rem' }}
                      >
                        ₹{vPrice.mrp.toFixed(0)}
                      </small>
                    )}
                  </div>
                  <small>{inStock ? `${v.stock_qty} in stock` : 'Sold out'}</small>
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
                  max={chosenVariant.stock_qty}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                />
              </label>
              <span className="sub-meta">
                SKU: <strong>{chosenVariant.sku}</strong>
                {chosenVariant.color ? ` · Color: ${chosenVariant.color}` : ''}
              </span>
            </div>
          )}

          <div className="pdp-cta-row">
            <button
              type="button"
              className="ghost-btn pdp-btn"
              disabled={outOfStock || adding}
              onClick={() => addItemToCart({ openCheckout: false })}
            >
              Add to Cart
            </button>
            <button
              type="button"
              className="primary-btn pdp-btn"
              disabled={outOfStock || adding}
              onClick={() => addItemToCart({ openCheckout: true })}
            >
              Buy Now · ₹
              {chosenVariant ? (activePricing.salePrice * Number(qty || 1)).toFixed(0) : '0'}
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '8px',
              marginTop: '14px',
              padding: '12px',
              borderRadius: '10px',
              backgroundColor: '#fff7ed',
              border: '1px solid #fed7aa',
              textAlign: 'center',
              fontSize: '0.78rem',
              color: '#7c2d12'
            }}
          >
            <div>
              <strong>Secure Checkout</strong>
              <div>UPI / Cards via PayU</div>
            </div>
            <div>
              <strong>Dispatch 24–48h</strong>
              <div>Est. 4–6 days</div>
            </div>
            <div>
              <strong>Quality Checked</strong>
              <div>Festive Packaging</div>
            </div>
          </div>

          {(product.category_slug === 'kanha-ji-poshak' ||
            product.category_slug === 'kids-ethnic-wear') && (
            <details
              style={{
                marginTop: '12px',
                padding: '10px 14px',
                borderRadius: '8px',
                border: '1px solid #e5e7eb',
                fontSize: '0.86rem'
              }}
            >
              <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
                Size Guide ({product.category_name})
              </summary>
              <p style={{ marginTop: '8px', color: '#4b5563', lineHeight: 1.5 }}>
                {product.category_slug === 'kanha-ji-poshak'
                  ? 'Size 0-1: ~2" height | Size 2-3: ~3.5" height | Size 4-5: ~5" height | Size 6+: 6"+ height.'
                  : '1-2 Yrs (Chest 21") | 2-3 Yrs (Chest 22") | 4-5 Yrs (Chest 24") | 6-7 Yrs (Chest 26").'}
              </p>
            </details>
          )}

          {product.care_instructions && (
            <div className="care-box">
              <strong>Wash &amp; Care Instructions</strong>
              <p>{product.care_instructions}</p>
            </div>
          )}
        </div>
      </div>

      <section className="admin-card" style={{ marginTop: '24px' }}>
        <h3>Customer Reviews ({reviews.length})</h3>

        <form onSubmit={handleSubmitReview} className="admin-form" style={{ marginBottom: '18px' }}>
          <div className="form-grid-2">
            <label>
              Your Rating
              <select value={ratingInput} onChange={(e) => setRatingInput(Number(e.target.value))}>
                <option value={5}>★★★★★ (5 - Excellent)</option>
                <option value={4}>★★★★☆ (4 - Very Good)</option>
                <option value={3}>★★★☆☆ (3 - Good)</option>
                <option value={2}>★★☆☆☆ (2 - Fair)</option>
                <option value={1}>★☆☆☆☆ (1 - Poor)</option>
              </select>
            </label>
            <label>
              Write a Review
              <input
                type="text"
                placeholder="Share fabric quality, fit, or festive look..."
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
              />
            </label>
          </div>
          <button
            type="submit"
            className="primary-btn"
            style={{ alignSelf: 'flex-start' }}
            disabled={submittingReview}
          >
            {submittingReview ? 'Posting...' : 'Submit Review'}
          </button>
        </form>

        {reviews.length === 0 ? (
          <p className="status-text">No reviews yet. Be the first to review this item!</p>
        ) : (
          <div className="orders-list">
            {reviews.map((rev) => (
              <div key={rev.id} className="order-card">
                <div className="order-card-top">
                  <strong>{rev.reviewer_name}</strong>
                  <span style={{ color: '#b45309', fontWeight: 700 }}>
                    {'★'.repeat(rev.rating)}
                    {'☆'.repeat(5 - rev.rating)}
                  </span>
                </div>
                {rev.comment && <p className="desc">{rev.comment}</p>}
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}