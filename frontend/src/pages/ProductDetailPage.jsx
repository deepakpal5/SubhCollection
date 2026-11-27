import { useEffect, useState, useCallback } from 'react';
import { apiRequest } from '../api';
import { buildCustomerHeaders } from '../storage';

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

  const [reviews, setReviews] = useState([]);
  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadReviews = useCallback(() => {
    if (!slug) return;
    apiRequest(`/products/${slug}/reviews`)
      .then(setReviews)
      .catch(() => {});
  }, [slug]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setErrorMsg('');
    apiRequest(`/products/${slug}`)
      .then((detail) => {
        setProduct(detail);
        const imgs = detail.images || [];
        setSelectedImage(
          imgs[0]?.image_url || detail.primary_image || 'https://placehold.co/600x500?text=Subh+Collection'
        );
        const firstInStock =
          detail.variants?.find((v) => Number(v.stock_qty) > 0) || detail.variants?.[0];
        setSelectedVariantId(firstInStock ? firstInStock.id : null);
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

  const chosenVariant = product.variants?.find((v) => v.id === Number(selectedVariantId));
  const outOfStock = !chosenVariant || Number(chosenVariant.stock_qty) <= 0;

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
      loadReviews();
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmittingReview(false);
    }
  }

  async function addItemToCart({ openCheckout = false } = {}) {
    if (outOfStock) return;
    setAdding(true);
    try {
      const updated = await apiRequest('/cart/items', {
        method: 'POST',
        headers: buildCustomerHeaders(testUserId),
        body: JSON.stringify({ variant_id: chosenVariant.id, quantity: Number(qty) })
      });
      if (openCheckout) {
        onCartUpdated(updated, { openDrawer: false });
        onBuyNow();
      } else {
        onCartUpdated(updated, { openDrawer: true });
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setAdding(false);
    }
  }

  return (
    <main className="catalog-main">
      <div className="breadcrumb-bar">
        <button type="button" className="ghost-btn" onClick={onBack}>
          ← Back to {product.category_name}
        </button>
      </div>

      <div className="pdp-grid">
        {/* Left: Image Gallery */}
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
          {(product.images || []).length > 1 && (
            <div className="pdp-thumbs">
              {product.images.map((img) => (
                <button
                  type="button"
                  key={img.id}
                  className={selectedImage === img.image_url ? 'thumb-btn active' : 'thumb-btn'}
                  onClick={() => setSelectedImage(img.image_url)}
                >
                  <img src={img.image_url} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Product Info & Actions */}
        <div className="pdp-info-card">
          <span className="cat-label">{product.category_name}</span>
          <h1 className="pdp-title">{product.title}</h1>

          <div className="pdp-price-block">
            <span className="pdp-price">
              ₹{chosenVariant ? Number(chosenVariant.price).toFixed(2) : Number(product.base_price).toFixed(2)}
            </span>
            <span className="sub-meta">Inclusive of all taxes</span>
          </div>

          <p className="pdp-desc">{product.description}</p>

          <div className="pdp-badges">
            {Number(product.is_fragile) === 1 && (
              <span className="badge fragile">Fragile · Extra Cushion Packing</span>
            )}
            <span className="default-badge">
              {Number(product.is_returnable) === 1 ? '7-Day Easy Exchange' : 'Non-Returnable Item'}
            </span>
          </div>

          <label className="field-label">Select Size / Age / Set</label>
          <div className="variant-list">
            {(product.variants || []).map((v) => (
              <button
                type="button"
                key={v.id}
                disabled={Number(v.stock_qty) <= 0}
                className={selectedVariantId === v.id ? 'variant-chip active' : 'variant-chip'}
                onClick={() => {
                  setSelectedVariantId(v.id);
                  setQty(1);
                }}
              >
                <span>{v.variant_label}</span>
                <strong>₹{Number(v.price).toFixed(0)}</strong>
                <small>{Number(v.stock_qty) > 0 ? `${v.stock_qty} in stock` : 'Sold out'}</small>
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
              {chosenVariant ? (Number(chosenVariant.price) * Number(qty || 1)).toFixed(0) : '0'}
            </button>
          </div>

          {product.care_instructions && (
            <div className="care-box">
              <strong>Wash & Care Instructions</strong>
              <p>{product.care_instructions}</p>
            </div>
          )}
        </div>
      </div>

      {/* Full-width Customer Reviews Section below PDP Grid */}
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