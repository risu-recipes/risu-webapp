import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { createAuthMiddleware } from "better-auth/api";
import type { Auth } from "./createAuth";

export type SessionData = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>;
export type AuthUser = SessionData["user"];
export type AuthSession = SessionData["session"];

/** What a hook around Better Auth's own routes gets */
export type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

/** Hono environment of our routes: the middleware fills these for every /api/v1 request */
export interface AppEnv {
  /** What the server passes to `app.fetch`: the address of the direct peer (Bun: `server.requestIP`) */
  Bindings: { peerIp?: string };
  Variables: {
    user: AuthUser | null;
    session: AuthSession | null;
    /** Set when the request authenticated with an API key instead of a session */
    apiKey: { id: string; scopes: ApiKeyScope[]; expiresAt: Date | null } | null;
    /** The client's address after trusted-proxy handling, see lib/http/clientIpMiddleware.ts */
    clientIp: string | undefined;
  };
}
