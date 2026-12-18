import type { Server } from "bun";

export interface MockProfile {
  sub: string;
  email: string;
  name?: string;
  email_verified?: boolean;
  groups?: string[];
}

/** The redirect URI the app must send to the token endpoint (public URL of the test context + callback path) */
export const expectedRedirectUri = "https://recipes.example.com/api/auth/callback/mock";

export interface MockOidc {
  discoveryUrl: string;
  /** Codes are single use, like a real provider's */
  issueCode: (profile: MockProfile) => string;
  /** What the token endpoint received last */
  lastTokenRequest: () => URLSearchParams | undefined;
  stop: () => void;
}

/** A tiny in-process OpenID provider: discovery, token and userinfo (no authorization page; tests go straight to the callback) */
export function startMockOidc(): MockOidc {
  const codes = new Map<string, MockProfile>();
  const tokens = new Map<string, MockProfile>();
  let tokenRequest: URLSearchParams | undefined;

  const server: Server<undefined> = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(request) {
      const url = new URL(request.url);
      const base = `http://127.0.0.1:${server.port}`;
      if (url.pathname === "/.well-known/openid-configuration") {
        return Response.json({
          issuer: base,
          authorization_endpoint: `${base}/authorize`,
          token_endpoint: `${base}/token`,
          userinfo_endpoint: `${base}/userinfo`,
          id_token_signing_alg_values_supported: ["RS256"],
        });
      }
      if (url.pathname === "/token" && request.method === "POST") {
        tokenRequest = new URLSearchParams(await request.text());
        const profile = codes.get(tokenRequest.get("code") ?? "");
        codes.delete(tokenRequest.get("code") ?? "");
        if (!profile || tokenRequest.get("redirect_uri") !== expectedRedirectUri || !tokenRequest.get("code_verifier")) {
          return Response.json({ error: "invalid_grant" }, { status: 400 });
        }
        const accessToken = crypto.randomUUID();
        tokens.set(accessToken, profile);
        return Response.json({ access_token: accessToken, token_type: "Bearer", expires_in: 3600, scope: "openid email profile" });
      }
      if (url.pathname === "/userinfo") {
        const profile = tokens.get(request.headers.get("authorization")?.replace("Bearer ", "") ?? "");
        return profile ? Response.json({ name: profile.email.split("@")[0], email_verified: true, ...profile }) : new Response("unauthorized", { status: 401 });
      }
      return new Response("not found", { status: 404 });
    },
  });

  return {
    discoveryUrl: `http://127.0.0.1:${server.port}/.well-known/openid-configuration`,
    issueCode(profile) {
      const code = crypto.randomUUID();
      codes.set(code, profile);
      return code;
    },
    lastTokenRequest: () => tokenRequest,
    stop: () => void server.stop(true),
  };
}
