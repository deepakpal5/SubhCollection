const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(
  /\/+$/,
  ''
);

export async function apiRequest(path, options = {}) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  const token = localStorage.getItem('subh_token');
  if (token) headers.Authorization = `Bearer ${token}`;

  const cartSession = localStorage.getItem('subh_cart_session');
  if (cartSession) headers['x-cart-session'] = cartSession;

  const response = await fetch(`${API_URL}${normalizedPath}`, {
    ...options,
    headers
  });

  const newSession = response.headers.get('x-cart-session');
  if (newSession) {
    localStorage.setItem('subh_cart_session', newSession);
  }

  const rawText = await response.text();
  let data = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      throw new Error(
        `Non-JSON response (${response.status}) from ${normalizedPath}: ${rawText.slice(0, 120)}`
      );
    }
  }

  if (!response.ok || !data || data.success === false) {
    const msg =
      (data && (data.message || data.error)) ||
      `Request failed with status ${response.status} on ${normalizedPath}`;
    throw new Error(msg);
  }

  return data.data !== undefined ? data.data : data;
}

// Submits a hidden HTML POST form to PayU's /_payment endpoint
export function redirectToPayU(actionUrl, params) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = actionUrl;

  Object.entries(params || {}).forEach(([key, value]) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = value ?? '';
    form.appendChild(input);
  });

  document.body.appendChild(form);
  form.submit();
}