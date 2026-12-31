import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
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

const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes of inactivity

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ImsUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [checking, setChecking] = useState(true);
  const lastActivityRef = useRef<number>(Date.now());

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

  const logout = useCallback(async () => {
    try {
      await apiRequest('/ims/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on forced/idle logout
    } finally {
      setUser(null);
      setPermissions([]);
      setCsrfToken(null);
    }
  }, []);

  // Auto-logout after 15 minutes of inactivity (including phone sleep / background)
  useEffect(() => {
    if (!user) return;
    lastActivityRef.current = Date.now();

    const markActive = () => {
      lastActivityRef.current = Date.now();
    };

    const checkIdle = () => {
      if (Date.now() - lastActivityRef.current >= IDLE_TIMEOUT_MS) {
        void logout();
      }
    };

    const onVisibility = () => {
      if (!document.hidden) {
        checkIdle();
      }
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    document.addEventListener('visibilitychange', onVisibility);
    const intervalId = window.setInterval(checkIdle, 15_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
    };
  }, [user, logout]);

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
