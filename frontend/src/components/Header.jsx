import { safeWriteStorage } from '../storage';
import squareLogo from '../assets/logo-square.png';
import collectionLogo from '../assets/CollectionLogo.png';
export default function Header({
  activePage,
  onNavigate,
  currentUser,
  onOpenAuth,
  cart,
  onOpenCart,
  testUserId,
  onTestUserIdChange
}) {
  const firstName = currentUser?.full_name?.trim().split(' ')[0];

  return (
    <header className="topbar">
      <div className="topbar-inner">
        {/* Brand Emblem & Title */}
     <div
  className="brand-block"
  onClick={() => onNavigate('shop')}
  role="button"
  tabIndex={0}
  onKeyDown={(e) => e.key === 'Enter' && onNavigate('shop')}
>
  <img
    src={squareLogo}
    alt="Subh"
    className="brand-square-img"
  />

  <div className="brand-text-group">
    <img
      src={collectionLogo}
      alt="Subh Collection"
      className="brand-wordmark-img"
    />
    <span className="brand-tag">Kanha Poshak · Kids Wear · Home Decor</span>
  </div>
</div>
        {/* Right Actions */}
        <div className="topbar-actions">
         
          

          {currentUser ? (
            <button
              type="button"
              className={`nav-pill profile-pill ${
                activePage === 'profile' || activePage === 'admin' ? 'active' : ''
              }`}
              onClick={() => onNavigate('profile')}
            >
              <span className="mini-avatar">{firstName?.[0]?.toUpperCase() || 'U'}</span>
              
            </button>
          ) : (
            <>
              <button
                type="button"
                className={`nav-pill ${activePage === 'profile' ? 'active' : ''}`}
                onClick={() => onNavigate('profile')}
              >
                My Profile
              </button>
              <button type="button" className="signin-btn" onClick={onOpenAuth}>
                Sign In
              </button>
            </>
          )}

          <div className="header-divider" />

          {/* Cart Icon Trigger */}
          <div
            className="cart-icon-trigger"
            onClick={onOpenCart}
            role="button"
            tabIndex={0}
            aria-label="Open shopping cart"
            onKeyDown={(e) => e.key === 'Enter' && onOpenCart()}
          >
            <div className="cart-icon-wrap">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                <path d="M3 6h18" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
              {(cart.totalQty || 0) > 0 && (
                <span className="cart-badge">{cart.totalQty}</span>
              )}
            </div>
            <div className="cart-meta">
              <span className="cart-label">Bag</span>
              <strong className="cart-total">₹{Number(cart.subtotal || 0).toFixed(0)}</strong>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}