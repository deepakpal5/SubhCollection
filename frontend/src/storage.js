export function safeReadStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch (_) {
    return null;
  }
}

export function safeWriteStorage(key, value) {
  try {
    if (value === null || value === undefined) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch (_) {}
}

export function safeReadUser() {
  const raw = safeReadStorage('subh_user');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

export function buildCustomerHeaders(testUserId) {
  const token = safeReadStorage('subh_token');
  if (token) return { Authorization: `Bearer ${token}` };
  if (testUserId) return { 'x-test-user-id': String(testUserId) };
  return {};
}

export function buildAdminHeaders(isTestAdmin) {
  const token = safeReadStorage('subh_token');
  if (token) return { Authorization: `Bearer ${token}` };
  if (isTestAdmin) return { 'x-test-admin': '1' };
  return {};
}