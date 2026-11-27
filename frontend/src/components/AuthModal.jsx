import { useState } from 'react';
import { apiRequest } from '../api';
import { safeWriteStorage } from '../storage';

const PASSWORD_CHECKS = [
  { id: 'len', label: 'At least 8 characters', test: (pw) => pw.length >= 8 },
  { id: 'upper', label: '1 capital letter (A-Z)', test: (pw) => /[A-Z]/.test(pw) },
  { id: 'lower', label: '1 small letter (a-z)', test: (pw) => /[a-z]/.test(pw) },
  { id: 'num', label: '1 number (0-9)', test: (pw) => /[0-9]/.test(pw) },
  {
    id: 'special',
    label: '1 special character (!@#$...)',
    test: (pw) => /[^A-Za-z0-9]/.test(pw)
  }
];

function isStrongPassword(pw) {
  return PASSWORD_CHECKS.every((rule) => rule.test(pw));
}

export default function AuthModal({ isOpen, onClose, onAuthenticated }) {
  const [authMode, setAuthMode] = useState('login');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authForm, setAuthForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    confirm_password: ''
  });
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  function switchMode(nextMode) {
    setAuthError('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setAuthMode(nextMode);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setAuthError('');

    if (authMode === 'register') {
      if (!isStrongPassword(authForm.password)) {
        setAuthError(
          'Password must be at least 8 characters and include 1 capital, 1 small, 1 numeric, and 1 special character.'
        );
        return;
      }
      if (authForm.password !== authForm.confirm_password) {
        setAuthError('Password and Re-enter Password do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = authMode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        authMode === 'login'
          ? { email: authForm.email.trim(), password: authForm.password }
          : {
              full_name: authForm.full_name.trim(),
              email: authForm.email.trim(),
              phone: authForm.phone.trim(),
              password: authForm.password
            };

      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      safeWriteStorage('subh_token', data.token);
      safeWriteStorage('subh_user', JSON.stringify(data.user));
      setAuthForm({
        full_name: '',
        email: '',
        phone: '',
        password: '',
        confirm_password: ''
      });
      onAuthenticated(data.user);
      onClose();
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop auth-backdrop" onClick={onClose}>
      <div className="modal-card devotional-auth-card" onClick={(e) => e.stopPropagation()}>
        {/* Royal Devotional Top Banner */}
        <div className="auth-hero-banner">
          <button
            type="button"
            className="auth-close-btn"
            onClick={onClose}
            aria-label="Close authentication modal"
          >
            ×
          </button>

          <div className="auth-sacred-crest" aria-hidden="true">
            <svg viewBox="0 0 36 36" fill="none">
              <path
                d="M18 5C15.5 10.5 14 14.5 18 20C22 14.5 20.5 10.5 18 5Z"
                fill="#FDE68A"
              />
              <path
                d="M18 20C12.5 16 8 16.5 6 20.5C10.5 22 14 21.5 18 20Z"
                fill="#FCD34D"
              />
              <path
                d="M18 20C23.5 16 28 16.5 30 20.5C25.5 22 22 21.5 18 20Z"
                fill="#FCD34D"
              />
              <path
                d="M9 24.5C13 26.8 23 26.8 27 24.5"
                stroke="#FDE68A"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <circle cx="18" cy="29.2" r="1.6" fill="#FDE68A" />
            </svg>
          </div>

          {/* <span className="auth-eyebrow">॥ श्री राधे कृष्ण ॥ · Official Store</span> */}
          <h2 className="auth-brand-heading">Subh Collection</h2>
          <p className="auth-subtitle">
            {authMode === 'login'
              ? 'Sign in to track your orders, saved addresses & festive wishlist'
              : 'Create your official account for fast checkout & order tracking'}
          </p>
        </div>

        {/* Scrollable Body */}
        <div className="auth-card-body">
          <div className="devotional-auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'login'}
              className={`devotional-tab ${authMode === 'login' ? 'active' : ''}`}
              onClick={() => switchMode('login')}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'register'}
              className={`devotional-tab ${authMode === 'register' ? 'active' : ''}`}
              onClick={() => switchMode('register')}
            >
              Create Account
            </button>
          </div>

          {authError && <div className="error-box auth-error-alert">{authError}</div>}

          <form onSubmit={handleSubmit} className="devotional-auth-form">
            {authMode === 'register' && (
              <>
                <label className="auth-field">
                  <span>Full Name</span>
                  <div className="auth-input-wrap">
                    <span className="auth-field-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4 20c1.8-3.8 5-5.5 8-5.5s6.2 1.7 8 5.5" />
                      </svg>
                    </span>
                    <input
                      type="text"
                      required
                      placeholder="Enter your full name"
                      value={authForm.full_name}
                      onChange={(e) => setAuthForm({ ...authForm, full_name: e.target.value })}
                    />
                  </div>
                </label>

                <label className="auth-field">
                  <span>Mobile Number</span>
                  <div className="auth-input-wrap">
                    <span className="auth-field-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                        <rect x="6" y="2" width="12" height="20" rx="2.5" />
                        <circle cx="12" cy="18" r="1" />
                      </svg>
                    </span>
                    <input
                      type="tel"
                      required
                      placeholder="10-digit mobile number"
                      value={authForm.phone}
                      onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                    />
                  </div>
                </label>
              </>
            )}

            <label className="auth-field">
              <span>Email Address</span>
              <div className="auth-input-wrap">
                <span className="auth-field-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m3 7 9 6 9-6" />
                  </svg>
                </span>
                <input
                  type="email"
                  required
                  placeholder="name@example.com"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                />
              </div>
            </label>

            <label className="auth-field">
              <span>Password</span>
              <div className="auth-input-wrap">
                <span className="auth-field-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <rect x="4" y="11" width="16" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder={authMode === 'register' ? 'Create strong password' : 'Enter password'}
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                />
                <button
                  type="button"
                  className="pwd-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </label>

            {authMode === 'register' && (
              <>
                <label className="auth-field">
                  <span>Re-enter Password</span>
                  <div className="auth-input-wrap">
                    <span className="auth-field-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                        <rect x="4" y="11" width="16" height="10" rx="2" />
                        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                      </svg>
                    </span>
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      placeholder="Re-enter your password"
                      value={authForm.confirm_password}
                      onChange={(e) =>
                        setAuthForm({ ...authForm, confirm_password: e.target.value })
                      }
                    />
                    <button
                      type="button"
                      className="pwd-eye-btn"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                    >
                      {showConfirmPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </label>

                <div className="password-rules-box">
                  {PASSWORD_CHECKS.map((rule) => {
                    const passed = rule.test(authForm.password);
                    return (
                      <div
                        key={rule.id}
                        className={`pw-rule-item ${passed ? 'passed' : ''}`}
                      >
                        <span>{passed ? '✓' : '•'}</span>
                        <span>{rule.label}</span>
                      </div>
                    );
                  })}
                  {authForm.confirm_password.length > 0 && (
                    <div
                      className={`pw-rule-item ${
                        authForm.password === authForm.confirm_password ? 'passed' : 'mismatch'
                      }`}
                    >
                      <span>{authForm.password === authForm.confirm_password ? '✓' : '✕'}</span>
                      <span>
                        {authForm.password === authForm.confirm_password
                          ? 'Passwords match'
                          : 'Passwords do not match'}
                      </span>
                    </div>
                  )}
                </div>
              </>
            )}

            <button
              type="submit"
              className="primary-btn full devotional-submit-btn"
              disabled={submitting}
            >
              {submitting
                ? 'Authenticating...'
                : authMode === 'login'
                ? 'Sign In to Subh Collection'
                : 'Create Official Account'}
            </button>
          </form>

          <div className="auth-trust-foot">
            <span>🔒 256-bit Encrypted Session</span>
            <span>·</span>
            <span>subhcollection.com</span>
          </div>
        </div>
      </div>
    </div>
  );
}