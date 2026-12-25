// All calls to the backend go through this file.

const TOKEN_KEY = 'expense-token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const saveToken = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

async function request(method, path, body) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  // A file is sent as FormData; the browser sets its content type itself.
  const isFile = body instanceof FormData;
  if (body && !isFile) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: isFile ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection and try again.');
  }

  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (response.ok) {
    // Every page listens for this and loads its numbers again.
    if (method !== 'GET' && !path.startsWith('/auth')) {
      window.dispatchEvent(new Event('data-changed'));
    }
    return data;
  }

  // The token expired: App listens for this event and shows the login page.
  if (response.status === 401 && token) {
    window.dispatchEvent(new Event('session-expired'));
  }
  const detail = data?.details?.[0];
  const error = new Error(
    detail
      ? `${detail.field}: ${detail.message}`
      : data?.error || 'The server is not responding. Try again in a moment.'
  );
  error.code = data?.code;
  throw error;
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  delete: (path) => request('DELETE', path),
};
