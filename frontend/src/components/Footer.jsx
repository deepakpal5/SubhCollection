import squareLogo from '../assets/logo-square.png';
import collectionLogo from '../assets/CollectionLogo.png';
export default function Footer({ onNavigateShop, onOpenPolicy }) {
  return (
    <footer className="store-footer">
      <div className="footer-inner">

        {/* Company Information */}
        <div className="footer-brand">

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





          {/* <span className="brand-title">Subh Collection</span> */}

          <p className="footer-description">
            Discover beautiful handcrafted creations for your little ones
            and your home. From baby clothing, winter wear and traditional
            outfits to handmade accessories and home décor, we bring
            comfort, creativity and quality together.
          </p>
        </div>

        {/* Footer Links */}
        <div className="footer-row">
          <button type="button" className="footer-link"
            onClick={() => onOpenPolicy('about')}>
            About Us
          </button>

          <button type="button" className="footer-link"
            onClick={() => onOpenPolicy('contact')}>
            Contact Us
          </button>

          <button type="button" className="footer-link"
            onClick={() => onOpenPolicy('privacy')}>
            Privacy Policy
          </button>

          <button type="button" className="footer-link"
            onClick={() => onOpenPolicy('shipping')}>
            Shipping Terms & Conditions
          </button>

          <button type="button" className="footer-link"
            onClick={() => onOpenPolicy('refund')}>
            Cancellation & Refund Policy
          </button>
        </div>

      </div>

      {/* Copyright */}
      <div className="footer-bottom">
        <span>
          © {new Date().getFullYear()} Subh Collection.
          All rights reserved.
        </span>

        <span className="payment-info">
          🔒 Secure Payments · UPI · Cards · NetBanking
        </span>
      </div>
    </footer>
  );
}
