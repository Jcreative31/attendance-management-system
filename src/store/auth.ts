/**
 * Minimal external store with a zustand-style selector API.
 * No new dependency (AGENTS.md); snapshots are stable references.
 */
import { useSyncExternalStore } from "react";
import type { User } from "@/types/domain";

const NO_PERMS: string[] = [];

export interface AuthState {
  user: User | null;
}

let state: AuthState = { user: null };
const listeners = new Set<() => void>();

function setState(next: Partial<AuthState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAuthStore<T>(selector: (s: AuthState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(state)
  );
}

/** Non-reactive access for code outside components (api client, guards). */
export const authStore = {
  getState: () => state,
  setUser: (user: User | null) => setState({ user }),
  /** Permission check usable outside React (wildcard `*` supported). */
  can(permission: string): boolean {
    const perms = state.user?.permissions ?? NO_PERMS;
    return perms.includes("*") || perms.includes(permission);
  },
};
