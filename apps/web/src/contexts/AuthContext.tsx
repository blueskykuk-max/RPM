'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { UserRole } from '@rpm/shared';
import { apiRequest, AuthUser, tokenStorage } from '@/lib/api-client';

interface AuthContextValue {
  user: AuthUser | null;
  activeRole: UserRole;
  isLoading: boolean;
  setSession: (user: AuthUser, accessToken: string, refreshToken: string) => void;
  refreshUser: () => Promise<void>;
  switchRole: (role: UserRole) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = tokenStorage.getAccessToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const me = await apiRequest<AuthUser>('/users/me', { method: 'GET', auth: 'user' });
      setUser(me);
    } catch {
      tokenStorage.clearTokens();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const setSession = useCallback(
    (nextUser: AuthUser, accessToken: string, refreshToken: string) => {
      tokenStorage.setTokens(accessToken, refreshToken);
      setUser(nextUser);
    },
    [],
  );

  const switchRole = useCallback(async (role: UserRole) => {
    const updated = await apiRequest<AuthUser>('/users/me', {
      method: 'PATCH',
      auth: 'user',
      body: JSON.stringify({ addRole: role, activeRole: role }),
    });
    setUser(updated);
  }, []);

  const logout = useCallback(async () => {
    try {
      if (tokenStorage.getAccessToken()) {
        await apiRequest('/auth/logout', { method: 'POST', auth: 'user' });
      }
    } catch {
      // ignore logout error
    } finally {
      tokenStorage.clearTokens();
      setUser(null);
    }
  }, []);

  const activeRole = user?.activeRole ?? UserRole.WORKER;

  return (
    <AuthContext.Provider
      value={{
        user,
        activeRole,
        isLoading,
        setSession,
        refreshUser,
        switchRole,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
