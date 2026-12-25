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
import PaymentConfirmationPage from './pages/PaymentConfirmationPage';
import './App.css';

const VALID_PAGES = new Set([
  'shop',
  'product',
  'checkout',
  'profile',
  'admin',
  'about',
  'contact',
  'privacy',
  'shipping',
  'refund',
  'payment-confirmation'
]);

function readRouteFromUrl() {
  const cleanPath = window.location.pathname.replace(/^\/+|\/+$/g, '');
  if (!cleanPath) return { page: 'shop', slug: null };

  if (cleanPath.startsWith('product/')) {
    return {
      page: 'product',
      slug: decodeURIComponent(cleanPath.replace('product/', ''))
    };
  }

  if (cleanPath.includes('payment-confirmation')) {
    return { page: 'payment-confirmation', slug: null };
  }

  if (VALID_PAGES.has(cleanPath)) {
    return { page: cleanPath, slug: null };
  }

  return { page: 'shop', slug: null };
}

function readOrderBannerFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const order = params.get('order') || params.get('txnid') || '';
  const status = params.get('status') || '';
  return order || status ? { order, status } : null;
}

export default function App() {
  const initialRoute = readRouteFromUrl();
  const [activePage, setActivePage] = useState(initialRoute.page);
  const [detailSlug, setDetailSlug] = useState(initialRoute.slug);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentUser, setCurrentUser] = useState(() => safeReadUser());
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState(false);

  const [cart, setCart] = useState({ items: [], totalQty: 0, subtotal: 0 });
  const [cartOpen, setCartOpen] = useState(false);

  const [testUserId, setTestUserId] = useState(
    () => safeReadStorage('subh_test_user_id') || '1'
  );

  const [orderBanner, setOrderBanner] = useState(() => readOrderBannerFromUrl());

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

  useEffect(() => {
    const onPopState = () => {
      const next = readRouteFromUrl();
      setActivePage(next.page);
      setDetailSlug(next.slug);
      setOrderBanner(readOrderBannerFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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

  function navigateTo(pageKey, slug = null) {
    const resolvedSlug = pageKey === 'product' ? (slug ?? detailSlug) : null;
    setActivePage(pageKey);
    setDetailSlug(resolvedSlug);

    let nextPath = '/';
    if (pageKey === 'product' && resolvedSlug) {
      nextPath = `/product/${encodeURIComponent(resolvedSlug)}`;
    } else if (pageKey !== 'shop') {
      nextPath = `/${pageKey}`;
    }

    if (window.location.pathname !== nextPath) {
      window.history.pushState({ page: pageKey, slug: resolvedSlug }, '', nextPath);
    }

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
            <strong>Order {orderBanner.order || 'Update'}</strong> — Payment status:{' '}
            <span>{orderBanner.status || 'updated'}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setOrderBanner(null);
              window.history.replaceState({}, '', window.location.pathname || '/');
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Page Content */}
      {activePage === 'payment-confirmation' && (
        <PaymentConfirmationPage
          status={orderBanner?.status || 'failed'}
          orderNumber={orderBanner?.order || ''}
          onRetryCheckout={() => {
            setOrderBanner(null);
            navigateTo('checkout');
          }}
          onViewOrders={() => {
            setOrderBanner(null);
            navigateTo('profile');
          }}
          onBackToShop={() => {
            setOrderBanner(null);
            navigateTo('shop');
          }}
        />
      )}

      {activePage === 'shop' && (
        <ShopPage
          searchQuery={searchQuery}
          testUserId={testUserId}
          onCartUpdated={handleCartUpdated}
          onOpenDetail={(slug) => navigateTo('product', slug)}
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