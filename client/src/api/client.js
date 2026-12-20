import axios from 'axios';

const TOKEN_KEY = 'docAssistant.token';

// The token lives in localStorage so a page refresh keeps you logged in.
// Trade-off: any script running on the page could read it, which is why
// the app must never render untrusted HTML.
export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

// Fired when the server rejects our token, so AuthContext can log out.
export const SESSION_EXPIRED_EVENT = 'auth:session-expired';

// In development Vite forwards "/api" to the Express server (see vite.config.js).
// For a separately hosted backend, set VITE_API_URL, e.g. https://api.example.com/api
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 30000,
});

// Attach the token to every request.
api.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// A 401 on a request that carried our current token means the session is no longer
// valid (expired, or the account was removed). A 401 without a token,
// such as a wrong password at login, is just an ordinary error.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const sent = error.config?.headers?.Authorization;
    if (error.response?.status === 401 && sent && sent === `Bearer ${tokenStorage.get()}`) {
      tokenStorage.clear();
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  },
);

// Turns any request error into { message, fieldErrors, code } for display.
// code: the server's stable name for the problem, if it has one.
export function getApiError(error) {
  if (error.response?.data) {
    return {
      message: error.response.data.message || 'Something went wrong',
      fieldErrors: error.response.data.error?.details || {},
      code: error.response.data.error?.details?.code,
    };
  }
  if (error.code === 'ECONNABORTED') {
    return { message: 'The server took too long to respond. Please try again.', fieldErrors: {} };
  }
  return { message: 'Cannot reach the server. Is the backend running?', fieldErrors: {} };
}

export default api;
