import type { Profile } from "../types";
import { request } from "./api";

export interface ManagedUser extends Profile {
  id: string;
  role: "admin" | "customer";
  disabled: boolean;
}
export type AccountAction =
  | "promote"
  | "demote"
  | "disable"
  | "enable"
  | "revoke"
  | "reset"
  | "temporary";
export const listUsers = (signal: AbortSignal) =>
  request<ManagedUser[]>("GET", "/admin/users", undefined, signal);
export function manageAccount(
  { id, email, role, disabled }: ManagedUser,
  action: AccountAction,
) {
  return request<ManagedUser | null>(
    "POST",
    "/admin/users/" + encodeURIComponent(id),
    { action, email, role, disabled },
  );
}
