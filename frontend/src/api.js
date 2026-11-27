const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export async function apiRequest(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  const token = localStorage.getItem('subh_token');
  if (token) headers.Authorization = `Bearer ${token}`;

  const cartSession = localStorage.getItem('subh_cart_session');
  if (cartSession) headers['x-cart-session'] = cartSession;

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers
  });

  const newSession = response.headers.get('x-cart-session');
  if (newSession) {
    localStorage.setItem('subh_cart_session', newSession);
  }

  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || 'Request failed');
  }
  return data.data;
}

// Submits a hidden HTML POST form to PayU's /_payment endpoint
export function redirectToPayU(actionUrl, params) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = actionUrl;

  Object.entries(params).forEach(([key, value]) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = value ?? '';
    form.appendChild(input);
  });

  document.body.appendChild(form);
  form.submit();
}