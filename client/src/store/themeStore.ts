import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type BackgroundTheme = 'light-plain' | 'light-3d' | 'dark-plain' | 'dark-3d';

interface ThemeStore {
  theme: BackgroundTheme;
  setTheme: (theme: BackgroundTheme) => void;
  toggleDark: () => void;
}

export const useThemeStore = create<ThemeStore>()(
  persist(
    (set) => ({
      theme: 'light-plain', // Default to clean, modern Light Theme

      setTheme: (theme) => set({ theme }),

      toggleDark: () =>
        set((state) => ({
          theme: state.theme.startsWith('dark') ? 'light-plain' : 'dark-plain'
        }))
    }),
    {
      name: 'mediguide-theme-storage-v2' // version bump to reset previous dark default
    }
  )
);
