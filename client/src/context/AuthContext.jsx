import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import api, { SESSION_EXPIRED_EVENT, tokenStorage } from '../api/client';
import { getPhotoUrl } from '../api/profile';
import { useTheme } from './ThemeContext';

export const AuthContext = createContext(null);

// Ends a login on the server, in the background: the user is signed out here
// even if the server cannot be reached.
const endLogin = (token) => api.post('/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});

// Holds the logged-in user for the whole app.
// status: 'loading' (checking a saved token) | 'authenticated' | 'guest'
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [photo, setPhoto] = useState(null); // { version, url }
  const [status, setStatus] = useState(() => (tokenStorage.get() ? 'loading' : 'guest'));

  const { setTheme } = useTheme();

  const clearSession = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
    setStatus('guest');
  }, []);

  // On first load, check a saved token with the server and restore the user.
  useEffect(() => {
    if (!tokenStorage.get()) return;
    let cancelled = false;
    api
      .get('/auth/me')
      .then(({ data }) => {
        if (cancelled) return;
        setUser(data.data.user);
        if (data.data.user.theme) setTheme(data.data.user.theme);
        setStatus('authenticated');
      })
      .catch(() => {
        if (!cancelled) clearSession();
      });
    return () => {
      cancelled = true;
    };
  }, [clearSession, setTheme]);

  // The API client fires this when the server rejects our token mid-session.
  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, clearSession);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, clearSession);
  }, [clearSession]);

  // Load the profile photo when there is a new one. Without it, or if that
  // fails, initials are shown.
  const version = user?.photoUpdatedAt ? `${user.id} ${user.photoUpdatedAt}` : null;
  useEffect(() => {
    if (!version) return undefined;
    let cancelled = false;
    getPhotoUrl()
      .then((url) => !cancelled && setPhoto({ version, url }))
      .catch(() => !cancelled && setPhoto(null));
    return () => {
      cancelled = true;
    };
  }, [version]);
  // Until a changed photo has loaded, the old one stays. Never another user's.
  const photoUrl = version && photo?.version.startsWith(`${user.id} `) ? photo.url : null;

  const startSession = useCallback(({ user: nextUser, token }) => {
    tokenStorage.set(token);
    setUser(nextUser);
    setStatus('authenticated');
    if (nextUser.theme) setTheme(nextUser.theme);
  }, [setTheme]);

  const login = useCallback(
    async (email, password) => {
      const { data } = await api.post('/auth/login', { email, password });
      startSession(data.data);
    },
    [startSession],
  );

  // Does not sign in: the user does that on the sign-in page. So the login
  // that comes with a new account is ended, or it would be listed as a device.
  const register = useCallback(async (name, email, password) => {
    const { data } = await api.post('/auth/register', { name, email, password });
    endLogin(data.data.token);
  }, []);

  const logout = useCallback(() => {
    const token = tokenStorage.get();
    if (token) endLogin(token);
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({ user, setUser, photoUrl, status, isAuthenticated: status === 'authenticated', login, register, logout }),
    [user, photoUrl, status, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
