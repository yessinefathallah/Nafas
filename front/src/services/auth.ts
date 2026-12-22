import { request, rest, useMockApi } from "./api";
import type { Address, Profile, User } from "../types";
export interface Credentials {
  email: string;
  password: string;
}
export interface AuthService {
  register: (data: Profile & Credentials) => Promise<User>;
  login: (data: Credentials) => Promise<User | { changeToken: string }>;
  reset: (data: Credentials, token?: string) => Promise<void>;
  update: (id: string, data: Profile) => Promise<User>;
  addresses: (id: string, addresses: Address[]) => Promise<User>;
  logout: () => Promise<void>;
}
// Simulation only. Credentials and personal data live in memory for this tab.
const accounts = new Map<string, { profile: User; password: string }>();
function account(id: string) {
  const match = accounts.get(id);
  if (!match) throw new Error("Session expirée. Reconnectez-vous.");
  return match;
}
function find(email: string) {
  return [...accounts.values()].find(
    (a) => a.profile.email.toLowerCase() === email.toLowerCase(),
  );
}
export const mockAuth: AuthService = {
  async register({ password, ...profile }) {
    if (find(profile.email))
      throw new Error(
        "Un compte de démonstration existe déjà pour cet e-mail.",
      );
    const user = { ...profile, id: crypto.randomUUID(), addresses: [] };
    accounts.set(user.id, { profile: user, password });
    return user;
  },
  async login({ email, password }) {
    const match = find(email);
    if (!match || match.password !== password)
      throw new Error(
        "Identifiants incorrects. Créez un compte de démonstration dans cet onglet.",
      );
    return match.profile;
  },
  async reset({ email, password }) {
    const match = find(email);
    if (!match)
      throw new Error(
        "Aucun compte de démonstration dans cet onglet pour cet e-mail.",
      );
    match.password = password;
  },
  async update(id, profile) {
    const match = find(profile.email);
    if (match && match.profile.id !== id)
      throw new Error("Cet e-mail est déjà utilisé.");
    const record = account(id);
    return (record.profile = { ...record.profile, ...profile });
  },
  async addresses(id, addresses) {
    const record = account(id);
    return (record.profile = { ...record.profile, addresses });
  },
  async logout() {},
};
export const auth: AuthService = useMockApi
  ? mockAuth
  : {
      register: rest.auth.register,
      login: rest.auth.login,
      logout: rest.auth.logout,
      update: (_, data) => rest.customer.update(data),
      addresses: (_, addresses) => request("PATCH", "/users/me", { addresses }),
      reset: ({ password }, token = location.hash.slice(1)) =>
        request("POST", "/auth/reset", {
          token,
          password,
        }),
    };
