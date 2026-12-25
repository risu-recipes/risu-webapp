import type { AdminCommunity, CommunityPreview, CreatedCommunityInvite, DiscoverRecipe } from "@risu/shared/community";
import type { Page } from "@risu/shared/page";
import type { Hono } from "hono";
import type { AppEnv } from "../lib/auth/types";
import type { TestUser } from "./authHelpers";
import type { TestContext } from "./createTestContext";
import { expect } from "bun:test";
import { createApp } from "../app";
import { ownPeerKeys } from "../lib/communities/peerKeysStore";
import { answerHeader } from "../lib/communities/peerSignature";
import { call } from "./apiHelpers";
import { createTestUser, jsonOf } from "./authHelpers";
import { createTestContext } from "./createTestContext";

export interface TestServer extends TestContext {
  name: string;
  origin: string;
  app: Hono<AppEnv>;
  /** The first user of a server is its admin */
  admin: TestUser;
}

/** `pass` lets the app of the server answer */
type Answer = (url: URL, pass: () => Promise<Response>) => Response | undefined | Promise<Response | undefined>;

/** Several servers in one process that reach each other by their addresses, as over the internet */
export function createNetwork() {
  const servers = new Map<string, TestServer>();
  const offline = new Set<string>();
  const requests: string[] = [];
  let answer: Answer | undefined;

  const fetch = async (url: string, init: { method?: string; headers: Record<string, string>; body?: string }) => {
    const target = new URL(url);
    requests.push(`${init.method ?? "GET"} ${target.host}${target.pathname.replace("/api/v1/peer", "")}`);
    const server = servers.get(target.origin);
    if (!server || offline.has(target.origin)) {
      throw new Error("connection refused");
    }
    const pass = async () => server.app.request(url, init);
    const replaced = await answer?.(target, pass);
    if (!replaced) {
      return pass();
    }
    // Still an answer of the server at that address, so it is signed with its key
    const headers = new Headers(replaced.headers);
    headers.set(...answerHeader(ownPeerKeys(server.ctx), new Headers(init.headers)));
    return new Response(replaced.body, { status: replaced.status, headers });
  };

  return {
    /** Every request between servers so far, like `POST mia.example.org/changed` */
    requests,
    async add(name: string, env: Record<string, string> = {}): Promise<TestServer> {
      const origin = `https://${name}.example.org`;
      const test = createTestContext({ RISU_SERVER_PUBLIC_URL: origin, RISU_DEFAULTS_INSTANCE_NAME: `${name}'s kitchen`, ...env }, {}, { fetch, lookup: async () => ["93.184.216.34"] });
      const server = { ...test, name, origin, app: createApp(test.ctx), admin: await createTestUser(test.ctx) };
      servers.set(origin, server);
      return server;
    },
    setOffline(server: TestServer, isOffline = true): void {
      if (isOffline) {
        offline.add(server.origin);
      } else {
        offline.delete(server.origin);
      }
    },
    /** Answers for a server instead of its app, e.g. as a newer version; undefined lets the app answer */
    answerWith(replacement: Answer | undefined): void {
      answer = replacement;
    },
    /** What the background work does by itself on a real server: everybody reads what changed at everybody else */
    async settle(): Promise<void> {
      for (const server of servers.values()) {
        await server.ctx.communities.checkAll();
      }
    },
    cleanup(): void {
      servers.forEach((server) => server.cleanup());
    },
  };
}

export type TestNetwork = ReturnType<typeof createNetwork>;

/** `call` as from the web app of that server: a request without a body needs the right origin */
export const callAt = (server: TestServer, user: Pick<TestUser, "cookie"> | undefined, path: string, options: { method?: string; body?: unknown } = {}) => call(server.app, user, path, { ...options, headers: { origin: server.origin } });

export async function createCommunity(server: TestServer, name = "Family kitchen"): Promise<AdminCommunity> {
  const response = await callAt(server, server.admin, "/admin/communities", { body: { name } });
  expect(response.status).toBe(201);
  return jsonOf(response);
}

export async function inviteLink(server: TestServer, communityId: string): Promise<string> {
  const response = await callAt(server, server.admin, `/admin/communities/${communityId}/invites`, { body: { label: "Somebody" } });
  expect(response.status).toBe(201);
  return ((await jsonOf(response)) as CreatedCommunityInvite).link;
}

export const join = (server: TestServer, link: string) => callAt(server, server.admin, "/admin/communities/join", { body: { link } });
export const preview = async (server: TestServer, link: string): Promise<CommunityPreview> => jsonOf(await callAt(server, server.admin, "/admin/communities/preview", { body: { link } }));

/** A community of these servers, the first one its admin; everybody has read everybody's recipes */
export async function connect(network: TestNetwork, [admin, ...others]: [TestServer, ...TestServer[]], name?: string): Promise<string> {
  const { id } = await createCommunity(admin, name);
  for (const server of others) {
    expect((await join(server, await inviteLink(admin, id))).status).toBe(201);
  }
  await network.settle();
  return id;
}

export async function communityOf(server: TestServer, id: string): Promise<AdminCommunity> {
  return jsonOf(await callAt(server, server.admin, `/admin/communities/${id}`));
}

export async function discover(server: TestServer, user: Pick<TestUser, "cookie"> | undefined, query = "from=everywhere"): Promise<Page<DiscoverRecipe>> {
  const response = await callAt(server, user, `/discover?${query}`);
  expect(response.status).toBe(200);
  return jsonOf(response);
}
