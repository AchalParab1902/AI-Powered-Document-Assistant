import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import api, { SESSION_EXPIRED_EVENT, tokenStorage } from '../api/client';

export const AuthContext = createContext(null);

// Holds the logged-in user for the whole app.
// status: 'loading' (checking a saved token) | 'authenticated' | 'guest'
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState(() => (tokenStorage.get() ? 'loading' : 'guest'));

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
        setStatus('authenticated');
      })
      .catch(() => {
        if (!cancelled) clearSession();
      });
    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  // The API client fires this when the server rejects our token mid-session.
  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, clearSession);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, clearSession);
  }, [clearSession]);

  const startSession = useCallback(({ user: nextUser, token }) => {
    tokenStorage.set(token);
    setUser(nextUser);
    setStatus('authenticated');
  }, []);

  const login = useCallback(
    async (email, password) => {
      const { data } = await api.post('/auth/login', { email, password });
      startSession(data.data);
    },
    [startSession],
  );

  const register = useCallback(
    async (name, email, password) => {
      const { data } = await api.post('/auth/register', { name, email, password });
      startSession(data.data);
    },
    [startSession],
  );

  const value = useMemo(
    () => ({ user, status, isAuthenticated: status === 'authenticated', login, register, logout: clearSession }),
    [user, status, login, register, clearSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
