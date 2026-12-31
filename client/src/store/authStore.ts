import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from '../types';
import { logoutUserSession } from '../lib/api';

interface AuthStore {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  setUser: (user: User | null) => void;
  setToken: (token: string | null) => void;
  login: (user: User, token: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,

      setUser: (user) => set({ user, isAuthenticated: Boolean(user) }),
      setToken: (token) => set({ token }),

      login: (user, token) => {
        localStorage.setItem('mediguide_auth_token', token);
        localStorage.setItem('mediguide_auth_user', JSON.stringify(user));
        set({ user, token, isAuthenticated: true });
      },

      logout: () => {
        logoutUserSession();
        set({ user: null, token: null, isAuthenticated: false });
      }
    }),
    {
      name: 'mediguide-auth-session',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated
      })
    }
  )
);
