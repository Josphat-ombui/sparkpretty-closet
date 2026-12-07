export const API = import.meta.env.VITE_API_URL || '/api';
export const API_BASE = API.replace(/\/api\/?$/, '');

const REFRESH_TOKEN_KEY = 'refreshToken';
const REQUEST_TIMEOUT = 45000;
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;
const NO_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

// Simple in-memory cache for GET requests (stale-while-revalidate)
const cache = new Map();
const CACHE_TTL_MS = 60 * 1000; // 1 minute

const getCacheKey = (path) => path;
const isCached = (key) => {
  const entry = cache.get(key);
  if (!entry) return false;
  return Date.now() - entry.timestamp < CACHE_TTL_MS;
};

const refreshSession = async () => {
  const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
  if (!refreshToken) return false;

  try {
    const res = await fetch(`${API}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    const data = await res.json();
    if (!res.ok || !data.data?.token) {
      throw new Error(data.message || 'Refresh failed');
    }
    localStorage.setItem('token', data.data.token);
    localStorage.setItem(REFRESH_TOKEN_KEY, data.data.refreshToken);
    return true;
  } catch {
    localStorage.removeItem('token');
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    return false;
  }
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const request = async (path, options = {}, allowRefresh = true, retryCount = 0) => {
  const token = localStorage.getItem('token');
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const sessionId = localStorage.getItem('sessionId');
  if (sessionId) headers['X-Session-Id'] = sessionId;
  // Correlation ID for observability
  headers['X-Request-ID'] = 'sp_' + Math.random().toString(36).slice(2) + Date.now().toString(36);

  // Return cached GET if available and not mutating
  if (options.method !== 'POST' && options.method !== 'PUT' && options.method !== 'PATCH' && options.method !== 'DELETE') {
    const key = getCacheKey(path);
    if (isCached(key)) {
      return cache.get(key).data;
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

  let res;
  try {
    res = await fetch(`${API}${path}`, { ...options, headers, signal: controller.signal });
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      throw new Error('The server is taking too long to respond. Please wait and try again.');
    }
    throw new Error('Could not reach the server. Please check your connection and try again.');
  } finally {
    clearTimeout(timeoutId);
  }

  // Auto-refresh on 401
  if (
    res.status === 401
    && allowRefresh
    && !NO_REFRESH_PATHS.some((p) => path.startsWith(p))
    && localStorage.getItem(REFRESH_TOKEN_KEY)
    && retryCount < MAX_RETRIES
  ) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return request(path, options, false, retryCount + 1);
    }
  }

  const data = await res.json().catch(() => ({}));

  // Cache successful GET responses
  if (res.ok && options.method !== 'POST' && options.method !== 'PUT' && options.method !== 'PATCH' && options.method !== 'DELETE') {
    const key = getCacheKey(path);
    cache.set(key, { data, timestamp: Date.now() });
  }

  if (!res.ok) {
    // Backend returns: { success: false, message, error: { code, message, details, requestId } }
    const errorMessage = data.message || data.error?.message || 'Request failed';
    const errorCode = data.error?.code || 'REQUEST_FAILED';
    const errorDetails = data.error?.details;
    const err = new Error(errorMessage);
    err.code = errorCode;
    err.details = errorDetails;
    err.status = res.status;
    err.requestId = data.error?.requestId;
    throw err;
  }

  return data;
};

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (path) => request(path, { method: 'DELETE' }),
};

export const clearApiCache = () => cache.clear();

export const formatPrice = (price) => {
  const n = Number(price);
  if (!Number.isFinite(n)) return 'KSh 0';
  return `KSh ${Math.round(n).toLocaleString('en-KE')}`;
};

export const generateSessionId = () => {
  let id = localStorage.getItem('sessionId');
  if (!id) {
    id = 'sp_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem('sessionId', id);
  }
  return id;
};

// Phone number normalization to 254XXXXXXXXX format (Kenya)
export const normalizePhone = (phone) => {
  const digits = String(phone).replace(/\D/g, '');
  if (digits.startsWith('254') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `254${digits.slice(1)}`;
  if (digits.startsWith('+254') || digits.startsWith('254')) return digits.replace('+', '');
  return digits; // fallback, backend will validate
};
