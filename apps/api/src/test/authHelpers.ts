import type { Hono } from "hono";
import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { eq } from "drizzle-orm";
import { user as userTable } from "../db/schema";
import { runInSetupScope } from "../lib/auth/setup/setupScope";

export const testOrigin = "https://recipes.example.com";
export const testPassword = "correct horse battery";

/** The `Cookie` header value for the Set-Cookie headers of a response */
export function cookieOf(response: Response | Headers): string {
  const headers = response instanceof Response ? response.headers : response;
  return headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .filter((pair) => !pair.endsWith("="))
    .join("; ");
}

export interface TestUserOptions {
  email?: string;
  role?: "admin" | "user";
  banned?: boolean;
  banExpires?: Date;
  /** Marks the address confirmed, as the verification link would */
  emailVerified?: boolean;
}

/** Creates an account through Better Auth and signs it in; returns the cookie to send */
export async function createTestUser(ctx: AppContext, options: TestUserOptions = {}) {
  const email = options.email ?? `user${crypto.randomUUID().slice(0, 8)}@example.com`;
  // Sign-up is closed on an empty instance, so tests open the setup scope like the setup flow does
  await runInSetupScope(() => ctx.auth.api.signUpEmail({ body: { email, password: testPassword, name: email.split("@")[0] } }));
  const { id, username } = ctx.db.select({ id: userTable.id, username: userTable.username }).from(userTable).where(eq(userTable.email, email)).get()!;
  // Sign in before banning: banned users cannot sign in
  const signedIn = await ctx.auth.api.signInEmail({ body: { email, password: testPassword }, returnHeaders: true });
  if (options.role || options.banned || options.emailVerified) {
    ctx.db
      .update(userTable)
      .set({ ...(options.role ? { role: options.role } : {}), banned: options.banned ?? false, banExpires: options.banExpires ?? null, emailVerified: options.emailVerified ?? false })
      .where(eq(userTable.id, id))
      .run();
  }
  return { id, email, username, cookie: cookieOf(signedIn.headers) };
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  cookie?: string;
  headers?: Record<string, string>;
  /** The address of the direct peer, as the server would report it */
  peerIp?: string;
}

export function request(app: Hono<AppEnv>, path: string, options: RequestOptions = {}) {
  const headers: Record<string, string> = { origin: testOrigin, ...options.headers };
  if (options.cookie) {
    headers.cookie = options.cookie;
  }
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
  }
  return app.request(path, {
    method: options.method ?? (options.body === undefined ? "GET" : "POST"),
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  }, { peerIp: options.peerIp });
}

/** Like `request`, as a program that sends an API key or access token instead of a session cookie */
export function requestWithKey(app: Hono<AppEnv>, secret: string, path: string, options: Pick<RequestOptions, "method" | "body"> = {}) {
  return request(app, path, { ...options, headers: { authorization: `Bearer ${secret}` } });
}

/** The parsed JSON body of a response, loosely typed for assertions */
export async function jsonOf(response: Response): Promise<any> {
  return response.json();
}

export type TestUser = Awaited<ReturnType<typeof createTestUser>>;
