import type { RegistrationMode } from "@risu/shared/instance";
import type { GenericOAuthConfig } from "better-auth/plugins";
import type { loadConfig } from "../../config/loadConfig";
import { parseGroups, recordEmailVerified, recordGroups } from "./oidcScope";

export type OidcProvider = ReturnType<typeof loadConfig>["auth"]["oidc"][number];

/** The endpoint Better Auth sends the browser back to after the provider (the login itself starts with `POST /sign-in/social`) */
const callbackPath = "/callback/:id";

/** The provider id of an OAuth callback request; undefined for any other request */
export function oidcProviderIdOf(context: { path?: string; params?: Record<string, string | undefined> } | null | undefined): string | undefined {
  return context?.path === callbackPath ? context.params?.id : undefined;
}

/** What Better Auth's `genericOAuth` plugin needs for the configured providers (discovery, PKCE, code flow) */
export function genericOAuthConfigs(providers: readonly OidcProvider[]): GenericOAuthConfig[] {
  return providers.map((provider) => ({
    providerId: provider.id,
    name: provider.name,
    discoveryUrl: provider.discovery_url,
    clientId: provider.client_id,
    clientSecret: provider.client_secret,
    scopes: [...provider.scopes],
    pkce: true,
    // The subject is the stable identity; a provider that sends no `sub` falls back to its own `id`
    accountSubject: ({ profile }) => String(profile.sub ?? profile.id ?? ""),
    mapProfileToUser: (profile) => {
      recordEmailVerified(profile.email_verified);
      // No claim at all (e.g. the "groups" scope was not requested) must not demote anybody
      if (provider.admin_group && profile.groups !== undefined) {
        recordGroups(parseGroups(profile.groups));
      }
      return {};
    },
  }));
}

export interface SignUpRequest {
  provider: Pick<OidcProvider, "allow_sign_up">;
  registration: RegistrationMode;
  /** Whether the request carries an open invite that fits the provider's email */
  hasValidInvite: boolean;
}

/**
 * Whether an unknown person may get an account by logging in through a provider. A provider with
 * `allow_sign_up` is the admin's explicit choice and lets anyone in whatever the registration mode;
 * otherwise the instance's registration mode decides.
 */
export function mayOidcSignUp({ provider, registration, hasValidInvite }: SignUpRequest): boolean {
  if (provider.allow_sign_up || registration === "open") {
    return true;
  }
  return registration === "invite" && hasValidInvite;
}

/** The role an `admin_group` setting asks for, or undefined when roles are not managed by the provider (no group set, or no claim seen) */
export function roleForGroups(adminGroup: string, groups: string[] | undefined): "admin" | "user" | undefined {
  if (!adminGroup || !groups) {
    return undefined;
  }
  return groups.includes(adminGroup) ? "admin" : "user";
}
