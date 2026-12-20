import { useEffect } from 'react';

export default function Toast({ message, type = 'success', onClose }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, 3200);
    return () => clearTimeout(timer);
  }, [message, onClose]);

  if (!message) return null;

  const isError = type === 'error';

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: '22px',
        right: '22px',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '12px 18px',
        borderRadius: '10px',
        backgroundColor: isError ? '#991b1b' : '#14532d',
        color: '#ffffff',
        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.2)',
        fontSize: '0.92rem',
        fontWeight: 500,
        maxWidth: '340px'
      }}
    >
      <span>{isError ? '!' : '✓'}</span>
      <span style={{ flex: 1 }}>{message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close notification"
        style={{
          background: 'transparent',
          border: 'none',
          color: '#fff',
          fontSize: '1.1rem',
          cursor: 'pointer',
          padding: 0,
          lineHeight: 1
        }}
      >
        ×
      </button>
    </div>
  );
}