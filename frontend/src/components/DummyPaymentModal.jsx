import { useState } from 'react';
import { apiRequest } from '../api';

export default function DummyPaymentModal({ pendingPayment, onClose, onVerified }) {
  const [mode, setMode] = useState('DUMMY_UPI');
  const [processing, setProcessing] = useState(false);

  if (!pendingPayment) return null;

  async function handleSimulate(outcome) {
    setProcessing(true);
    try {
      const result = await apiRequest('/payu/dummy-verify', {
        method: 'POST',
        body: JSON.stringify({
          txnid: pendingPayment.txnid,
          outcome,
          payment_mode: mode
        })
      });
      onVerified(result);
    } catch (err) {
      alert(err.message);
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <span className="cat-label">Test Mode · Dummy Payment Gateway</span>
        <h2>Verify Order Payment</h2>
        <p className="desc">
          Order <strong>{pendingPayment.orderNumber}</strong> · Txn ID:{' '}
          <code>{pendingPayment.txnid}</code>
        </p>

        <div className="order-items-box" style={{ margin: '14px 0' }}>
          <div className="order-line-item">
            <span>Items Subtotal</span>
            <span>₹{Number(pendingPayment.subtotal).toFixed(2)}</span>
          </div>
          <div className="order-line-item">
            <span>Shipping</span>
            <span>₹{Number(pendingPayment.shippingAmount).toFixed(2)}</span>
          </div>
          <div className="order-line-item">
            <strong>Payable Amount</strong>
            <strong>₹{Number(pendingPayment.totalAmount).toFixed(2)}</strong>
          </div>
        </div>

        <label className="field-label">Simulated Payment Method</label>
        <div className="variant-list" style={{ marginBottom: '16px' }}>
          {[
            { id: 'DUMMY_UPI', label: 'UPI / QR (Test)' },
            { id: 'DUMMY_CARD', label: 'Debit / Credit Card' },
            { id: 'DUMMY_NB', label: 'Net Banking' }
          ].map((m) => (
            <button
              type="button"
              key={m.id}
              className={mode === m.id ? 'variant-chip active' : 'variant-chip'}
              onClick={() => setMode(m.id)}
            >
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <button
            type="button"
            className="primary-btn full"
            disabled={processing}
            onClick={() => handleSimulate('success')}
          >
            {processing ? 'Verifying...' : 'Simulate Payment Success (Mark Paid)'}
          </button>

          <button
            type="button"
            className="ghost-btn"
            disabled={processing}
            onClick={() => handleSimulate('failed')}
          >
            Simulate Payment Failed (Cancel & Restore Stock)
          </button>

          <button type="button" className="remove-link" disabled={processing} onClick={onClose}>
            Keep Pending & Close
          </button>
        </div>
      </div>
    </div>
  );
}