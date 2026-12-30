import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import type { AdminUser, ImsUser } from '../types';
import { apiRequest, setCsrfToken } from '../services/apiClient';

interface AuthContextValue {
  user: ImsUser | null;
  permissions: string[];
  admin: AdminUser | null;
  checking: boolean;
  hasPermission: (permKey: string) => boolean;
  login: (email: string, password: string) => Promise<void>;
  imsLogin: (identifier: string, password: string) => Promise<ImsUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  permissions: [],
  admin: null,
  checking: true,
  hasPermission: () => false,
  login: async () => {},
  imsLogin: async () => {
    throw new Error('AuthProvider not initialized');
  },
  logout: async () => {},
  refreshSession: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ImsUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [checking, setChecking] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const res = await apiRequest<{
        user: ImsUser;
        permissions: string[];
        csrfToken: string | null;
      }>('/ims/auth/me');
      setUser(res.data.user);
      setPermissions(res.data.permissions ?? []);
      setCsrfToken(res.data.csrfToken);
    } catch {
      // Fallback check for legacy admin-only session
      try {
        const res = await apiRequest<{ admin: AdminUser; csrfToken: string | null }>('/auth/me');
        const adm = res.data.admin;
        setUser({
          id: adm.id,
          username: adm.email,
          email: adm.email,
          phone: null,
          fullName: adm.name,
          role: 'ADMIN',
          mustChangePassword: false,
          legacyAdminId: adm.id,
        });
        setPermissions(['*']);
        setCsrfToken(res.data.csrfToken);
      } catch {
        setUser(null);
        setPermissions([]);
        setCsrfToken(null);
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const imsLogin = async (identifier: string, password: string): Promise<ImsUser> => {
    const res = await apiRequest<{
      user: ImsUser;
      permissions: string[];
      csrfToken: string;
    }>('/ims/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    setCsrfToken(res.data.csrfToken);
    setUser(res.data.user);
    setPermissions(res.data.permissions ?? []);
    return res.data.user;
  };

  const login = async (email: string, password: string) => {
    await imsLogin(email, password);
  };

  const logout = async () => {
    try {
      await apiRequest('/ims/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setPermissions([]);
      setCsrfToken(null);
    }
  };

  const admin = useMemo<AdminUser | null>(() => {
    if (!user || user.role !== 'ADMIN') return null;
    return {
      id: user.legacyAdminId ?? user.id,
      name: user.fullName,
      email: user.email ?? user.username,
      role: 'admin',
    };
  }, [user]);

  const hasPermission = useCallback(
    (permKey: string) => {
      if (!user) return false;
      if (user.role === 'ADMIN') return true;
      return permissions.includes(permKey);
    },
    [user, permissions]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        permissions,
        admin,
        checking,
        hasPermission,
        login,
        imsLogin,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
