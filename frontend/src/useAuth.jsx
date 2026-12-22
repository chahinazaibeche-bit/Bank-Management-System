import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { get, post, getToken, setToken, setUnauthorizedHandler } from '../services/api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  const clear = useCallback(() => { setToken(null); setUser(null); }, []);

  useEffect(() => {
    setUnauthorizedHandler(clear);
    if (!getToken()) { setReady(true); return; }
    get('/auth/me').then((r) => setUser(r.user)).catch(clear).finally(() => setReady(true));
  }, [clear]);

  const value = useMemo(() => ({
    user, ready,
    isAdmin: user?.role === 'admin',
    async login(username, password) {
      const r = await post('/auth/login', { username, password });
      setToken(r.token);
      setUser(r.user);
    },
    async register(form) {
      await post('/auth/register', form);
      const r = await post('/auth/login', { username: form.username, password: form.password });
      setToken(r.token);
      setUser(r.user);
    },
    async logout() {
      try { await post('/auth/logout'); } catch { /* token may already be invalid */ }
      clear();
    },
    async refresh() { setUser((await get('/auth/me')).user); },
  }), [user, ready, clear]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
