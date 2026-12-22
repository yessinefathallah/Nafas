import { create } from "zustand";
import type { User, CheckoutValues } from "../types";
import { auth } from "../services/auth";
interface Session {
  user?: User;
  draft?: Partial<CheckoutValues>;
  identify: (user: User) => void;
  save: (draft?: Partial<CheckoutValues>) => void;
  logout: () => Promise<void>;
}
export const useSession = create<Session>()((set) => ({
  identify: (user) =>
    set((state) => ({
      user,
      draft: !state.user || state.user.id === user.id ? state.draft : undefined,
    })),
  save: (draft) => set({ draft }),
  logout: async () => {
    await auth.logout();
    set({ user: undefined, draft: undefined });
  },
}));
