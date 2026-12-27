import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { AdminUser } from '../types';
import { apiRequest, setCsrfToken } from '../services/apiClient';

interface AuthContextValue {
  admin: AdminUser | null;
  checking: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  admin: null,
  checking: true,
  login: async () => {},
  logout: async () => {},
  refreshSession: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const res = await apiRequest<{ admin: AdminUser; csrfToken: string | null }>('/auth/me');
      setAdmin(res.data.admin);
      setCsrfToken(res.data.csrfToken);
    } catch {
      setAdmin(null);
      setCsrfToken(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ admin: AdminUser; csrfToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setCsrfToken(res.data.csrfToken);
    setAdmin(res.data.admin);
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      setAdmin(null);
      setCsrfToken(null);
    }
  };

  return (
    <AuthContext.Provider value={{ admin, checking, login, logout, refreshSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
