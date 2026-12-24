import type { AppContext } from "../../context";
import { apiKeyScopes } from "@risu/shared/apiKey";
import { appOrigin } from "../config/appUrl";

type Config = Pick<AppContext["config"], "server" | "mcp" | "api">;

/** Connecting an AI needs MCP, and MCP needs API access: its tokens go through the same gate as API keys */
export function isOAuthEnabled(config: Pick<Config, "mcp" | "api">): boolean {
  return config.mcp.enabled && config.api.enabled;
}

/** The addresses of the OAuth flow; the instance itself is the issuer (`public_url` has no path) */
export function oauthUrls(config: Pick<Config, "server">) {
  const issuer = appOrigin(config);
  return {
    issuer,
    authorize: `${issuer}/oauth/authorize`,
    token: `${issuer}/oauth/token`,
    register: `${issuer}/oauth/register`,
    revoke: `${issuer}/oauth/revoke`,
    /** The protected resource: the MCP endpoint */
    resource: `${issuer}/api/v1/mcp`,
    resourceMetadata: `${issuer}/.well-known/oauth-protected-resource/api/v1/mcp`,
    /** The pages of the web app, on the same host */
    consentPage: (requestId: string) => `/connect?request=${encodeURIComponent(requestId)}`,
    errorPage: (reason: string) => `/connect/error?reason=${encodeURIComponent(reason)}`,
  };
}

/** RFC 8414 */
export function authorizationServerMetadata(config: Config) {
  const urls = oauthUrls(config);
  return {
    issuer: urls.issuer,
    authorization_endpoint: urls.authorize,
    token_endpoint: urls.token,
    registration_endpoint: urls.register,
    revocation_endpoint: urls.revoke,
    scopes_supported: [...apiKeyScopes],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    authorization_response_iss_parameter_supported: true,
  };
}

/** RFC 9728 */
export function protectedResourceMetadata(config: Config, resourceName: string) {
  const urls = oauthUrls(config);
  return {
    resource: urls.resource,
    authorization_servers: [urls.issuer],
    scopes_supported: [...apiKeyScopes],
    bearer_methods_supported: ["header"],
    resource_name: resourceName,
  };
}

/** What a 401 of the MCP endpoint carries, so a client finds where to log in */
export function wwwAuthenticate(config: Pick<Config, "server">, error?: "invalid_token"): string {
  return `Bearer resource_metadata="${oauthUrls(config).resourceMetadata}"${error ? `, error="${error}"` : ""}`;
}
