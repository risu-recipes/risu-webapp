import { AsyncLocalStorage } from "node:async_hooks";

interface OidcLogin {
  /** The `groups` claim of the provider's profile, once Better Auth has fetched it */
  groups?: string[];
  /** Whether the provider's profile said the email is verified */
  emailVerified?: boolean;
}

const scope = new AsyncLocalStorage<OidcLogin>();

/** Runs a request of Better Auth so the profile mapping and the session creation of one OIDC login can share the groups claim */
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

/** Whether the provider of the OIDC login in progress said its email is verified; false outside of one */
export function emailVerifiedOfLogin(): boolean {
  return scope.getStore()?.emailVerified === true;
}

/** The groups of the OIDC login in progress; undefined outside of one or when the provider sent no usable claim */
export function groupsOfLogin(): string[] | undefined {
  return scope.getStore()?.groups;
}

/** The `groups` claim as a list of names; a single string counts as one group, anything else as none */
export function parseGroups(claim: unknown): string[] {
  if (typeof claim === "string") {
    return claim ? [claim] : [];
  }
  return Array.isArray(claim) ? claim.filter((group): group is string => typeof group === "string") : [];
}
