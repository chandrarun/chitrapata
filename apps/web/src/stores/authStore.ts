import { create } from 'zustand';

const TOKEN_KEY = 'chitrapata.adminToken';
const ADMIN_KEY = 'chitrapata.adminUser';

export type AdminSession = {
  id: string;
  username: string;
  displayName: string;
  role: string;
};

type AuthState = {
  token: string | null;
  admin: AdminSession | null;
  loginOpen: boolean;
  setLoginOpen: (open: boolean) => void;
  setSession: (token: string, admin: AdminSession) => void;
  clearSession: () => void;
  hydrate: () => void;
};

function readStored(): { token: string | null; admin: AdminSession | null } {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const raw = localStorage.getItem(ADMIN_KEY);
    const admin = raw ? (JSON.parse(raw) as AdminSession) : null;
    return { token, admin };
  } catch {
    return { token: null, admin: null };
  }
}

export const useAuthStore = create<AuthState>((set) => ({
  ...(typeof window !== 'undefined' ? readStored() : { token: null, admin: null }),
  loginOpen: false,
  setLoginOpen: (open) => set({ loginOpen: open }),
  setSession: (token, admin) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(ADMIN_KEY, JSON.stringify(admin));
    set({ token, admin, loginOpen: false });
  },
  clearSession: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ADMIN_KEY);
    set({ token: null, admin: null });
  },
  hydrate: () => {
    const { token, admin } = readStored();
    set({ token, admin });
  },
}));

export function getAdminToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
