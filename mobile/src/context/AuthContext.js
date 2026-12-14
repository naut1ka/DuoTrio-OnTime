import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import ApiService, { setUnauthorizedHandler } from '../services/ApiService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [email, setEmail] = useState(null);
  const [ready, setReady] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const [storedToken, storedEmail] = await Promise.all([
        ApiService.getToken(),
        ApiService.getEmail(),
        ApiService.removeLegacyCache(),
      ]);
      if (!active) return;
      setToken(storedToken);
      setEmail(storedEmail);
      setReady(true);
    })();
    setUnauthorizedHandler(() => {
      setToken(null);
      setSessionExpired(true);
    });
    return () => {
      active = false;
      setUnauthorizedHandler(null);
    };
  }, []);

  const signIn = useCallback(async (userEmail, password) => {
    const data = await ApiService.login(userEmail, password);
    setEmail(String(userEmail).trim().toLowerCase());
    setSessionExpired(false);
    setToken(data.token);
    return data;
  }, []);

  const signUp = useCallback(async (userEmail, password) => {
    await ApiService.register(userEmail, password);
    return signIn(userEmail, password);
  }, [signIn]);

  const signOut = useCallback(async () => {
    await ApiService.logout();
    setSessionExpired(false);
    setEmail(null);
    setToken(null);
  }, []);

  const value = useMemo(
    () => ({ token, email, ready, sessionExpired, signIn, signUp, signOut }),
    [token, email, ready, sessionExpired, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
