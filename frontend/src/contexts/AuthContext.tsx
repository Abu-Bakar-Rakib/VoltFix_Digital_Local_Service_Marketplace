import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from '../types';
import { authService } from '../services/auth.service';
import { getJwtRemainingMs, refreshAccessToken } from '../services/api';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (data: { email: string; password: string; nidNumber?: string }) => Promise<User>;
  register: (data: any) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isCustomer: boolean;
  isElectrician: boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const normalizeStoredUser = (u: any): User | null => {
    if (!u) return null;
    if (u.role === 'ELECTRICIAN') {
      return { ...u, role: 'SERVICE_PROVIDER' };
    }
    return u;
  };

  // Initial state is restored ONLY from active sessionStorage if user explicitly signed in.
  // Guest visits and new windows/tabs are strictly null (Guest).
  const [user, setUser] = useState<User | null>(() => {
    const saved = sessionStorage.getItem('voltfix_user');
    const token = sessionStorage.getItem('voltfix_token');
    if (!saved || !token) return null;
    try {
      return normalizeStoredUser(JSON.parse(saved));
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState<boolean>(false);

  // Proactively wipe out persistent localStorage so no background or automated auto-login occurs
  useEffect(() => {
    localStorage.removeItem('voltfix_token');
    localStorage.removeItem('voltfix_user');

    const handleLogoutEvent = () => {
      setUser(null);
    };

    window.addEventListener('voltfix_auth_logout', handleLogoutEvent);
    return () => window.removeEventListener('voltfix_auth_logout', handleLogoutEvent);
  }, []);

  const refreshUser = async () => {
    if (!sessionStorage.getItem('voltfix_token')) return;
    try {
      const me = await authService.getMe();
      sessionStorage.setItem('voltfix_user', JSON.stringify(me));
      setUser(me);
    } catch {
      // Keep existing session on transient errors; explicit 401 is handled by API interceptor
    }
  };

  useEffect(() => {
    if (sessionStorage.getItem('voltfix_token')) {
      refreshUser();
    }
  }, []);

  // Keep active role sessions alive across idle intervals & browser sleep by refreshing proactively before 30m JWT expiry
  useEffect(() => {
    if (!user) return;
    let timerId: number | null = null;

    const scheduleRefresh = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      const token = sessionStorage.getItem('voltfix_token');
      const remainingMs = getJwtRemainingMs(token);
      if (remainingMs === null) return;

      const refreshLeadMs = 3 * 60_000;
      if (remainingMs <= refreshLeadMs) {
        refreshAccessToken();
        return;
      }
      const delay = Math.min(Math.max(5_000, remainingMs - refreshLeadMs), 2_000_000_000);
      timerId = window.setTimeout(() => {
        refreshAccessToken();
      }, delay);
    };

    const handleWakeup = () => {
      if (document.visibilityState === 'hidden') return;
      const remainingMs = getJwtRemainingMs(sessionStorage.getItem('voltfix_token'));
      if (remainingMs !== null && remainingMs <= 5 * 60_000) {
        refreshAccessToken();
      } else {
        scheduleRefresh();
      }
    };

    scheduleRefresh();
    window.addEventListener('voltfix_token_refreshed', scheduleRefresh);
    document.addEventListener('visibilitychange', handleWakeup);
    window.addEventListener('focus', handleWakeup);

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener('voltfix_token_refreshed', scheduleRefresh);
      document.removeEventListener('visibilitychange', handleWakeup);
      window.removeEventListener('focus', handleWakeup);
    };
  }, [user?.id]);

  const login = async (credentials: { email: string; password: string; nidNumber?: string }): Promise<User> => {
    const result = await authService.login(credentials);
    sessionStorage.setItem('voltfix_token', result.accessToken);
    sessionStorage.setItem('voltfix_user', JSON.stringify(result.user));
    setUser(result.user);
    return result.user;
  };

  const register = async (data: any): Promise<User> => {
    const result = await authService.register(data);
    // Automatic login is disabled: do NOT auto-login or store credentials on register.
    // The user must explicitly sign in using their email and password.
    return result.user;
  };

  const logout = async () => {
    const activeRole = user?.role;
    try {
      await authService.logout(activeRole);
    } catch {
      // Ignore network errors on logout
    } finally {
      sessionStorage.removeItem('voltfix_token');
      sessionStorage.removeItem('voltfix_user');
      localStorage.removeItem('voltfix_token');
      localStorage.removeItem('voltfix_user');
      setUser(null);
      window.dispatchEvent(new Event('voltfix_auth_logout'));
    }
  };

  const isCustomer = user?.role === 'CUSTOMER';
  const isElectrician = user?.role === 'SERVICE_PROVIDER';
  const isAdmin = user?.role === 'ADMIN';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        refreshUser,
        isCustomer,
        isElectrician,
        isAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
