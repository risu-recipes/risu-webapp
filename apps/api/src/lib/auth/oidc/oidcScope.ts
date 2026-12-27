import { AsyncLocalStorage } from "node:async_hooks";

interface OidcLogin {
  groups?: string[];
  emailVerified?: boolean;
}

const scope = new AsyncLocalStorage<OidcLogin>();

/** Shares the groups claim between profile mapping and session creation */
export function runInOidcScope<T>(fn: () => Promise<T>): Promise<T> {
  return scope.run({}, fn);
}

export function recordGroups(groups: string[]): void {
  const login = scope.getStore();
  if (login) {
    login.groups = groups;
  }
}

export function recordEmailVerified(claim: unknown): void {
  const login = scope.getStore();
  if (login) {
    // Some providers send the claim as a string
    login.emailVerified = claim === true || claim === "true";
  }
}

export function emailVerifiedOfLogin(): boolean {
  return scope.getStore()?.emailVerified === true;
}

/** undefined outside an OIDC login or without a usable claim */
export function groupsOfLogin(): string[] | undefined {
  return scope.getStore()?.groups;
}

/** A single string counts as one group, other values as none */
export function parseGroups(claim: unknown): string[] {
  if (typeof claim === "string") {
    return claim ? [claim] : [];
  }
  return Array.isArray(claim) ? claim.filter((group): group is string => typeof group === "string") : [];
}
