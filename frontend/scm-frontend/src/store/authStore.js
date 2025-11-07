import { create } from 'zustand';

export const useAuthStore = create((set) => ({
  whoami: null,
  setWhoami: (user) => set({ whoami: user }),
  clear: () => set({ whoami: null }),
}));
