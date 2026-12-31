'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { apiFetch } from '@/lib/api';
import type { UserProfile } from '@/lib/types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isIntentionalSignOut: () => boolean;
  markIntentionalSignOut: () => void;
  refreshUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const intentionalSignOutRef = useRef(false);

  const setAuthenticatedUser: React.Dispatch<
    React.SetStateAction<UserProfile | null>
  > = useCallback((action) => {
    setUser((prev) => {
      const next = typeof action === 'function' ? action(prev) : action;
      if (next !== null) {
        intentionalSignOutRef.current = false;
      }
      return next;
    });
  }, []);

  const markIntentionalSignOut = useCallback(() => {
    intentionalSignOutRef.current = true;
  }, []);

  const isIntentionalSignOut = useCallback(
    () => intentionalSignOutRef.current,
    [],
  );

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: UserProfile }>('/api/users/me');
      intentionalSignOutRef.current = false;
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    intentionalSignOutRef.current = true;
    try {
      await apiFetch('/api/auth/logout', { method: 'POST', skipRefresh: true });
    } catch {
      // Dọn trạng thái phía client an toàn ngay cả khi phiên đã hết hạn
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isIntentionalSignOut,
        markIntentionalSignOut,
        refreshUser,
        setUser: setAuthenticatedUser,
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
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
