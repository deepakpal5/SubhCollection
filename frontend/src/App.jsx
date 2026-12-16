import { useEffect, useState, useCallback } from 'react';
import { apiRequest } from './api';
import { buildCustomerHeaders, safeReadStorage, safeReadUser } from './storage';
import Header from './components/Header';
import CartDrawer from './components/CartDrawer';
import AuthModal from './components/AuthModal';
import ShopPage from './pages/ShopPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CheckoutPage from './pages/CheckoutPage';
import ProfilePage from './pages/ProfilePage';
import AdminPage from './pages/AdminPage';
import Footer from './components/Footer';
import AboutPage from './pages/AboutPage';
import ContactPage from './pages/ContactPage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import ShippingPolicyPage from './pages/ShippingPolicyPage';
import RefundPolicyPage from './pages/RefundPolicyPage';
import './App.css';

export default function App() {
  const [activePage, setActivePage] = useState('shop');
  const [detailSlug, setDetailSlug] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentUser, setCurrentUser] = useState(() => safeReadUser());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState(false);

  const [cart, setCart] = useState({ items: [], totalQty: 0, subtotal: 0 });
  const [cartOpen, setCartOpen] = useState(false);

  const [testUserId, setTestUserId] = useState(
    () => safeReadStorage('subh_test_user_id') || '1'
  );

  const [orderBanner, setOrderBanner] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const order = params.get('order');
    const status = params.get('status');
    return order ? { order, status } : null;
  });

  const loadCart = useCallback(async () => {
    try {
      const data = await apiRequest('/cart', {
        headers: buildCustomerHeaders(testUserId)
      });
      setCart(data);
    } catch (err) {
      console.error('Cart load error:', err.message);
    }
  }, [testUserId]);

  useEffect(() => {
    loadCart();
  }, [loadCart]);

  function handleCartUpdated(updatedCart, { openDrawer = false } = {}) {
    setCart(updatedCart);
    if (openDrawer) setCartOpen(true);
  }

  async function handleUpdateCartQty(variantId, nextQty) {
    try {
      const updated = await apiRequest(`/cart/items/${variantId}`, {
        method: 'PATCH',
        headers: buildCustomerHeaders(testUserId),
        body: JSON.stringify({ quantity: Number(nextQty) })
      });
      setCart(updated);
    } catch (err) {
      alert(err.message);
    }
  }

  function handleLogout() {
    localStorage.removeItem('subh_token');
    localStorage.removeItem('subh_user');
    sessionStorage.removeItem('subh_token');
    sessionStorage.removeItem('subh_user');
    setCurrentUser(null);
    setPendingCheckout(false);
    navigateTo('shop');
  }

  function navigateTo(pageKey) {
    setActivePage(pageKey);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleBuyNowFromDetail() {
    if (!currentUser) {
      setPendingCheckout(true);
      setAuthModalOpen(true);
      return;
    }
    navigateTo('checkout');
  }

  return (
    <div className="store-shell">
      {/* Top Bar — Always at top across all pages */}
      <Header
        activePage={activePage}
        onNavigate={navigateTo}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        currentUser={currentUser}
        onOpenAuth={() => {
          setPendingCheckout(false);
          setAuthModalOpen(true);
        }}
        cart={cart}
        onOpenCart={() => setCartOpen(true)}
        testUserId={testUserId}
        onTestUserIdChange={setTestUserId}
      />

      {orderBanner && (
        <div className={`order-banner ${orderBanner.status === 'success' ? 'ok' : 'warn'}`}>
          <div>
            <strong>Order {orderBanner.order}</strong> — Payment status:{' '}
            <span>{orderBanner.status || 'updated'}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setOrderBanner(null);
              window.history.replaceState({}, '', '/');
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Page Content */}
      {activePage === 'shop' && (
        <ShopPage
          searchQuery={searchQuery}
          testUserId={testUserId}
          onCartUpdated={handleCartUpdated}
          onOpenDetail={(slug) => {
            setDetailSlug(slug);
            navigateTo('product');
          }}
        />
      )}

      {activePage === 'product' && (
        <ProductDetailPage
          slug={detailSlug}
          testUserId={testUserId}
          onBack={() => navigateTo('shop')}
          onCartUpdated={handleCartUpdated}
          onBuyNow={handleBuyNowFromDetail}
        />
      )}

      {activePage === 'checkout' && (
        <CheckoutPage
          cart={cart}
          testUserId={testUserId}
          currentUser={currentUser}
          onBackToShop={() => navigateTo('shop')}
          onCartUpdated={handleCartUpdated}
          onOrderCompleted={(verified) => {
            setOrderBanner({
              order: verified.orderNumber,
              status: verified.payment_status
            });
            navigateTo('profile');
          }}
        />
      )}

      {activePage === 'profile' && (
        <ProfilePage
          testUserId={testUserId}
          currentUser={currentUser}
          onUserUpdated={(updated) => setCurrentUser(updated)}
          onOpenAuth={() => {
            setPendingCheckout(false);
            setAuthModalOpen(true);
          }}
          onLogout={handleLogout}
          onNavigate={navigateTo}
        />
      )}

      {activePage === 'admin' && String(currentUser?.role || '').toLowerCase() === 'admin' && (
        <AdminPage currentUser={currentUser} />
      )}

      {activePage === 'about' && <AboutPage onBackToShop={() => navigateTo('shop')} />}
      {activePage === 'contact' && <ContactPage onBackToShop={() => navigateTo('shop')} />}
      {activePage === 'privacy' && <PrivacyPolicyPage onBackToShop={() => navigateTo('shop')} />}
      {activePage === 'shipping' && <ShippingPolicyPage onBackToShop={() => navigateTo('shop')} />}
      {activePage === 'refund' && <RefundPolicyPage onBackToShop={() => navigateTo('shop')} />}

      {/* Footer — Always at bottom across every page */}
      <Footer
        onNavigateShop={() => navigateTo('shop')}
        onOpenPolicy={(pageKey) => navigateTo(pageKey)}
      />

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onUpdateQty={handleUpdateCartQty}
        isLoggedIn={Boolean(currentUser)}
        onOpenLogin={() => {
          setPendingCheckout(true);
          setAuthModalOpen(true);
        }}
        onProceedCheckout={() => {
          setCartOpen(false);
          navigateTo('checkout');
        }}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingCheckout(false);
        }}
        onAuthenticated={(user) => {
          setCurrentUser(user);
          setAuthModalOpen(false);
          loadCart();
          if (pendingCheckout) {
            setPendingCheckout(false);
            navigateTo('checkout');
          }
        }}
      />
    </div>
  );
}