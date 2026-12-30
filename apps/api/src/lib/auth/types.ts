import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { createAuthMiddleware } from "better-auth/api";
import type { Auth } from "./createAuth";

export type SessionData = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>;
export type AuthUser = SessionData["user"];
export type AuthSession = SessionData["session"];

export type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

/** Filled by middleware for every /api/v1 request */
export interface AppEnv {
  /** Direct peer address (`server.requestIP`) */
  Bindings: {
    peerIp?: string;
    /** Keeps a connection open that stays quiet for longer than the server's idle timeout */
    answersLate?: () => void;
  };
  Variables: {
    user: AuthUser | null;
    session: AuthSession | null;
    /** Set for API key auth instead of a session */
    apiKey: { id: string; scopes: ApiKeyScope[]; expiresAt: Date | null } | null;
    /** After trusted-proxy handling (clientIpMiddleware.ts) */
    clientIp: string | undefined;
  };
}
