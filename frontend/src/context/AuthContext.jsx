import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem('fte_access_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data.user);
    } catch (_err) {
      localStorage.removeItem('fte_access_token');
      localStorage.removeItem('fte_refresh_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { user: u, accessToken, refreshToken } = res.data.data;
    localStorage.setItem('fte_access_token', accessToken);
    if (refreshToken) localStorage.setItem('fte_refresh_token', refreshToken);
    setUser(u);
    return u;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register', payload);
    const { user: u, accessToken, refreshToken } = res.data.data;
    localStorage.setItem('fte_access_token', accessToken);
    if (refreshToken) localStorage.setItem('fte_refresh_token', refreshToken);
    setUser(u);
    return u;
  };

  const logout = async () => {
    try {
      const refreshToken = localStorage.getItem('fte_refresh_token');
      await api.post('/auth/logout', refreshToken ? { refreshToken } : {});
    } catch (_err) {
      // ignore logout error
    }
    localStorage.removeItem('fte_access_token');
    localStorage.removeItem('fte_refresh_token');
    setUser(null);
  };

  const refreshProfile = async () => {
    const res = await api.get('/auth/me');
    setUser(res.data.data.user);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
