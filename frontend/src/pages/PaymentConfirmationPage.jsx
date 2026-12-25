export default function PaymentConfirmationPage({
  status = 'failed',
  orderNumber = '',
  onRetryCheckout,
  onViewOrders,
  onBackToShop
}) {
  const normalized = String(status || '').toLowerCase();
  const isSuccess = normalized === 'success' || normalized === 'paid';

  return (
    <main
      style={{
        maxWidth: '540px',
        margin: '60px auto',
        padding: '32px 24px',
        borderRadius: '14px',
        border: '1px solid #e5e7eb',
        background: '#ffffff',
        textAlign: 'center'
      }}
    >
      <div
        style={{
          width: '56px',
          height: '56px',
          margin: '0 auto 16px',
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '26px',
          background: isSuccess ? '#dcfce7' : '#fee2e2',
          color: isSuccess ? '#15803d' : '#b91c1c'
        }}
      >
        {isSuccess ? '✓' : '✕'}
      </div>

      <h1 style={{ margin: '0 0 10px', fontSize: '24px' }}>
        {isSuccess ? 'Payment Successful!' : 'Payment Cancelled or Failed'}
      </h1>

      <p style={{ margin: '0 0 16px', color: '#4b5563', lineHeight: 1.6 }}>
        {isSuccess
          ? 'Thank you for your order with Subh Collection. We have received your payment and are preparing your shipment.'
          : 'Your payment was not completed, so no money has been charged. Your items are still safe in your cart.'}
      </p>

      {orderNumber && (
        <p
          style={{
            margin: '0 0 24px',
            padding: '8px 12px',
            display: 'inline-block',
            borderRadius: '8px',
            background: '#f3f4f6',
            fontSize: '14px'
          }}
        >
          Order Ref: <strong>{orderNumber}</strong>
        </p>
      )}

      <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
        {isSuccess ? (
          <button
            type="button"
            onClick={onViewOrders}
            style={{
              padding: '10px 20px',
              borderRadius: '8px',
              border: 'none',
              background: '#111827',
              color: '#fff',
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            View My Orders
          </button>
        ) : (
          <button
            type="button"
            onClick={onRetryCheckout}
            style={{
              padding: '10px 20px',
              borderRadius: '8px',
              border: 'none',
              background: '#111827',
              color: '#fff',
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            Retry Payment
          </button>
        )}

        <button
          type="button"
          onClick={onBackToShop}
          style={{
            padding: '10px 20px',
            borderRadius: '8px',
            border: '1px solid #d1d5db',
            background: '#fff',
            color: '#111827',
            cursor: 'pointer',
            fontWeight: 600
          }}
        >
          Continue Shopping
        </button>
      </div>
    </main>
  );
}