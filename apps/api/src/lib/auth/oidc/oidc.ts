import type { RegistrationMode } from "@risu/shared/instance";
import type { GenericOAuthConfig } from "better-auth/plugins";
import type { loadConfig } from "../../config/loadConfig";
import { parseGroups, recordEmailVerified, recordGroups } from "./oidcScope";

export type OidcProvider = ReturnType<typeof loadConfig>["auth"]["oidc"][number];

const callbackPath = "/callback/:id";

export function oidcProviderIdOf(context: { path?: string; params?: Record<string, string | undefined> } | null | undefined): string | undefined {
  return context?.path === callbackPath ? context.params?.id : undefined;
}

export function genericOAuthConfigs(providers: readonly OidcProvider[]): GenericOAuthConfig[] {
  return providers.map((provider) => ({
    providerId: provider.id,
    name: provider.name,
    discoveryUrl: provider.discovery_url,
    clientId: provider.client_id,
    clientSecret: provider.client_secret,
    scopes: [...provider.scopes],
    pkce: true,
    // Falls back to `id` for providers without `sub`
    accountSubject: ({ profile }) => String(profile.sub ?? profile.id ?? ""),
    mapProfileToUser: (profile) => {
      recordEmailVerified(profile.email_verified);
      // A missing claim (scope not requested) must not demote anybody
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
  hasValidInvite: boolean;
}

/** `allow_sign_up` admits anyone regardless of registration mode */
export function mayOidcSignUp({ provider, registration, hasValidInvite }: SignUpRequest): boolean {
  if (provider.allow_sign_up || registration === "open") {
    return true;
  }
  return registration === "invite" && hasValidInvite;
}

/** undefined when roles are not provider-managed (no group or no claim) */
export function roleForGroups(adminGroup: string, groups: string[] | undefined): "admin" | "user" | undefined {
  if (!adminGroup || !groups) {
    return undefined;
  }
  return groups.includes(adminGroup) ? "admin" : "user";
}
