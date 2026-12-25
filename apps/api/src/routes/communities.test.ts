import type { AdminCommunity } from "@risu/shared/community";
import type { TestNetwork, TestServer } from "../test/communityHelpers";
import { peerListsSchema, peerOverviewSchema } from "@risu/shared/peer";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { communities, communityInvites, instanceSettings, peerRecipes } from "../db/schema";
import { communityOrThrow } from "../lib/communities/communities";
import { signMemberList } from "../lib/communities/memberList";
import { changeList, distribute } from "../lib/communities/membership";
import { ownPeerKeys } from "../lib/communities/peerKeysStore";
import { createPublicRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { callAt, communityOf, connect, createCommunity, createNetwork, discover, inviteLink, join, preview } from "../test/communityHelpers";

let network: TestNetwork;
let jan: TestServer;
let mia: TestServer;

beforeEach(async () => {
  network = createNetwork();
  jan = await network.add("jan");
  mia = await network.add("mia");
});

afterEach(() => network.cleanup());

const namesIn = (community: AdminCommunity) => community.members.map(({ name }) => name).sort();
const statusAndError = async (response: Response) => [response.status, (await jsonOf(response)).error];
const membersOf = async (server: TestServer, id: string) => namesIn(await communityOf(server, id));
const adminOf = async (server: TestServer, id: string) => (await communityOf(server, id)).members.find(({ isAdmin }) => isAdmin)?.name;
const keyOf = async (server: TestServer, id: string, name: string) => (await communityOf(server, id)).members.find((member) => member.name === name)!.key;
const inCommunity = (server: TestServer) => server.ctx.db.select().from(communities).all().length;
const serverAction = (server: TestServer, id: string, key: string, action = "", method = "POST") => callAt(server, server.admin, `/admin/communities/${id}/servers/${key}${action}`, { method });
const leave = (server: TestServer, id: string) => callAt(server, server.admin, `/admin/communities/${id}/leave`, { method: "POST" });

/** As if every member had joined two hours ago, so a missing one is no longer taken for one that is just joining */
function joinedLongAgo(server: TestServer, id: string): void {
  const [row] = server.ctx.db.select().from(communities).where(eq(communities.id, id)).all();
  const list = row.list.replaceAll(/"joinedAt":"[^"]+"/g, `"joinedAt":"${new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()}"`);
  const keys = ownPeerKeys(server.ctx);
  const isAdmin = (JSON.parse(list) as { admin: string }).admin === keys.publicKey;
  // The others only take what the admin server signed
  server.ctx.db.update(communities).set(isAdmin ? signMemberList(keys, JSON.parse(list)) : { list }).where(eq(communities.id, id)).run();
}

describe("joining a community", () => {
  it("shows the members first, then makes the server one everywhere", async () => {
    const paul = await network.add("paul");
    const { id } = await createCommunity(jan);
    const link = await inviteLink(jan, id);
    expect(link).toMatch(/^https:\/\/jan\.example\.org\/community\/[\w-]{43}$/);
    expect(await preview(mia, link)).toEqual({ name: "Family kitchen", servers: [{ name: "jan's kitchen", origin: "https://jan.example.org", isAdmin: true }] });
    const joined = await join(mia, link);
    expect(joined.status).toBe(201);
    expect(await jsonOf(joined)).toMatchObject({ id, name: "Family kitchen", isAdmin: false, invites: [] });
    expect((await join(paul, await inviteLink(jan, id))).status).toBe(201);
    for (const server of [jan, mia, paul]) {
      expect(await membersOf(server, id)).toEqual(["jan's kitchen", "mia's kitchen", "paul's kitchen"]);
      expect(await adminOf(server, id)).toBe("jan's kitchen");
    }
  });

  it("takes each invite once, and none that has expired or was deleted", async () => {
    const paul = await network.add("paul");
    const { id } = await createCommunity(jan);
    const used = await inviteLink(jan, id);
    await join(mia, used);
    expect(await statusAndError(await join(paul, used))).toEqual([409, "community_invite_invalid"]);
    const expired = await inviteLink(jan, id);
    jan.ctx.db.update(communityInvites).set({ expiresAt: new Date(Date.now() - 1000) }).run();
    expect(await statusAndError(await join(paul, expired))).toEqual([409, "community_invite_invalid"]);
    const deleted = await inviteLink(jan, id);
    const [invite] = (await communityOf(jan, id)).invites;
    expect(invite.label).toBe("Somebody");
    expect((await callAt(jan, jan.admin, `/admin/communities/${id}/invites/${invite.id}`, { method: "DELETE" })).status).toBe(204);
    expect(await statusAndError(await join(paul, deleted))).toEqual([409, "community_invite_invalid"]);
    expect(await statusAndError(await join(paul, "https://jan.example.org/register?invite=x"))).toEqual([409, "community_invite_invalid"]);
    expect(inCommunity(paul)).toBe(0);
  });

  it("refuses a server that cannot be called back, and leaves the invite open", async () => {
    const { id } = await createCommunity(jan);
    const link = await inviteLink(jan, id);
    network.setOffline(mia);
    expect(await statusAndError(await join(mia, link))).toEqual([409, "address_not_reachable"]);
    network.setOffline(mia, false);
    expect((await join(mia, link)).status).toBe(201);
  });

  it("refuses a server under the address of another one", async () => {
    const { id } = await createCommunity(jan);
    const link = await inviteLink(jan, id);
    // The one that answers at the address has another key
    const paul = await network.add("paul", { RISU_SERVER_PUBLIC_URL: "https://mia.example.org" });
    expect(await statusAndError(await join(paul, link))).toEqual([409, "address_not_reachable"]);
    expect(await membersOf(jan, id)).toEqual(["jan's kitchen"]);
  });

  it("is in also when the answer that says so got lost", async () => {
    const { id } = await createCommunity(jan);
    const link = await inviteLink(jan, id);
    network.answerWith(async (url, pass) => {
      if (url.pathname.endsWith("/join")) {
        await pass();
        throw new Error("connection reset");
      }
      return undefined;
    });
    expect((await join(mia, link)).status).toBe(201);
    expect(await membersOf(mia, id)).toEqual(["jan's kitchen", "mia's kitchen"]);
  });

  it("gives a new member the lists that passed the admin role on, for others that missed them", async () => {
    const paul = await network.add("paul");
    const id = await connect(network, [jan, mia]);
    await serverAction(jan, id, await keyOf(jan, id, "mia's kitchen"), "/make-admin");
    expect((await join(paul, await inviteLink(mia, id))).status).toBe(201);
    expect(paul.ctx.db.select().from(communities).get()!.handovers).toHaveLength(1);
  });

  it("does not join twice, or its own community", async () => {
    const id = await connect(network, [jan, mia]);
    expect(await statusAndError(await join(mia, await inviteLink(jan, id)))).toEqual([409, "already_in_community"]);
    expect(await statusAndError(await join(jan, await inviteLink(jan, id)))).toEqual([409, "already_in_community"]);
  });

  it("takes the place of a server that was at the same address, as after it was set up again", async () => {
    const id = await connect(network, [jan, mia]);
    await createPublicRecipe(mia.app, mia.admin, "Pho");
    const again = await network.add("mia");
    await createPublicRecipe(again.app, again.admin, "Pho");
    expect((await join(again, await inviteLink(jan, id))).status).toBe(201);
    await network.settle();
    expect(await membersOf(jan, id)).toEqual(["jan's kitchen", "mia's kitchen"]);
    expect((await discover(jan, jan.admin)).items.map(({ title }) => title)).toEqual(["Pho"]);
  });

  it("works for a server that was removed while it was offline and does not know it yet", async () => {
    const id = await connect(network, [jan, mia]);
    network.setOffline(mia);
    await serverAction(jan, id, await keyOf(jan, id, "mia's kitchen"), "", "DELETE");
    network.setOffline(mia, false);
    expect(inCommunity(mia)).toBe(1);
    expect((await join(mia, await inviteLink(jan, id))).status).toBe(201);
    expect(await membersOf(jan, id)).toEqual(["jan's kitchen", "mia's kitchen"]);
  });

  it("leaves the invite open when it takes longer than the other server waits", async () => {
    const slow = await network.add("slow", { RISU_COMMUNITIES_TIMEOUT_SECONDS: "1" });
    const { id } = await createCommunity(slow);
    const link = await inviteLink(slow, id);
    network.answerWith(async (url, pass) => {
      if (url.origin === mia.origin) {
        await Bun.sleep(950);
        return pass();
      }
      return undefined;
    });
    expect((await join(mia, link)).status).toBe(502);
    network.answerWith(undefined);
    expect((await join(mia, link)).status).toBe(201);
  });

  it("needs an address with https", async () => {
    const home = await network.add("home", { RISU_SERVER_PUBLIC_URL: "http://home.example.org" });
    expect(await statusAndError(await callAt(home, home.admin, "/admin/communities", { body: { name: "Mine" } }))).toEqual([409, "community_needs_https"]);
    expect(await jsonOf(await callAt(home, home.admin, "/admin/communities/address"))).toEqual({ origin: "http://home.example.org", status: "needs_https" });
    expect((await jsonOf(await callAt(jan, jan.admin, "/admin/communities/address"))).status).toBe("ok");
    network.setOffline(jan);
    expect((await jsonOf(await callAt(jan, jan.admin, "/admin/communities/address"))).status).toBe("unreachable");
  });

  it("tells everybody on the server once, and those of the first server when it gets company", async () => {
    const user = await createTestUser(mia.ctx);
    await connect(network, [jan, mia]);
    for (const [server, who] of [[mia, user], [mia, mia.admin], [jan, jan.admin]] as const) {
      const { items } = await jsonOf(await callAt(server, who, "/notifications"));
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({ kind: "community_joined", data: { communityName: "Family kitchen", otherServers: 1 } });
    }
  });

  it("is for admins only", async () => {
    const { id } = await createCommunity(jan);
    const user = await createTestUser(jan.ctx);
    expect((await callAt(jan, user, "/admin/communities")).status).toBe(403);
    expect((await callAt(jan, user, `/admin/communities/${id}/invites`, { body: { label: "x" } })).status).toBe(403);
    expect((await callAt(jan, user, "/communities")).status).toBe(200);
    expect((await callAt(jan, undefined, "/communities")).status).toBe(401);
  });

  it("is not there at all when it is switched off", async () => {
    const off = await network.add("off", { RISU_COMMUNITIES_ENABLED: "false" });
    expect((await callAt(off, off.admin, "/admin/communities")).status).toBe(404);
    expect((await callAt(off, undefined, "/peer")).status).toBe(404);
  });
});

describe("the members of a community", () => {
  let paul: TestServer;
  let id: string;

  beforeEach(async () => {
    paul = await network.add("paul");
    id = await connect(network, [jan, mia, paul]);
  });

  it("are removed by the admin server alone, and forget the community and its recipes", async () => {
    await createPublicRecipe(jan.app, jan.admin, "Ramen");
    await network.settle();
    expect(mia.ctx.db.select().from(peerRecipes).all()).toHaveLength(1);
    const miaKey = await keyOf(jan, id, "mia's kitchen");
    expect((await serverAction(paul, id, miaKey, "", "DELETE")).status).toBe(403);
    expect((await serverAction(jan, id, miaKey, "", "DELETE")).status).toBe(200);
    expect(inCommunity(mia)).toBe(0);
    expect(mia.ctx.db.select().from(peerRecipes).all()).toEqual([]);
    expect(await membersOf(paul, id)).toEqual(["jan's kitchen", "paul's kitchen"]);
  });

  it("find out later when they were offline while the list changed", async () => {
    network.setOffline(mia);
    await serverAction(jan, id, await keyOf(jan, id, "mia's kitchen"), "", "DELETE");
    expect(inCommunity(mia)).toBe(1);
    network.setOffline(mia, false);
    await mia.ctx.communities.checkAll();
    expect(inCommunity(mia)).toBe(0);
  });

  it("follow a new admin, also when they missed that the role passed on", async () => {
    network.setOffline(paul);
    expect((await serverAction(jan, id, await keyOf(jan, id, "mia's kitchen"), "/make-admin")).status).toBe(200);
    expect(await adminOf(jan, id)).toBe("mia's kitchen");
    expect(await adminOf(mia, id)).toBe("mia's kitchen");
    // The new admin already changed the list again, signed with its own key
    const lena = await network.add("lena");
    expect((await join(lena, await inviteLink(mia, id))).status).toBe(201);
    network.setOffline(paul, false);
    await paul.ctx.communities.checkAll();
    expect(await adminOf(paul, id)).toBe("mia's kitchen");
    expect(await membersOf(paul, id)).toEqual(["jan's kitchen", "lena's kitchen", "mia's kitchen", "paul's kitchen"]);
    expect((await callAt(jan, jan.admin, `/admin/communities/${id}/invites`, { body: { label: "x" } })).status).toBe(403);
  });

  it("can get the admin role after they missed that it passed on before", async () => {
    network.setOffline(paul);
    await serverAction(jan, id, await keyOf(jan, id, "mia's kitchen"), "/make-admin");
    network.setOffline(paul, false);
    expect((await serverAction(mia, id, await keyOf(mia, id, "paul's kitchen"), "/make-admin")).status).toBe(200);
    for (const server of [jan, mia, paul]) {
      expect(await adminOf(server, id)).toBe("paul's kitchen");
    }
  });

  it("are not thrown out when they missed that somebody joined, who is the admin now", async () => {
    const lena = await network.add("lena");
    network.setOffline(paul);
    await join(lena, await inviteLink(jan, id));
    await serverAction(jan, id, await keyOf(jan, id, "lena's kitchen"), "/make-admin");
    network.setOffline(paul, false);
    joinedLongAgo(lena, id);
    await lena.ctx.communities.checkAll();
    expect(await membersOf(lena, id)).toHaveLength(4);
    expect(await adminOf(paul, id)).toBe("lena's kitchen");
  });

  describe("when the answer of the new admin gets lost", () => {
    let miaKey: string;
    let paulKey: string;

    /** Mia hears that she has the role, and nobody hears from her */
    const loseMia = () => network.answerWith(async (url, pass) => {
      if (url.origin === mia.origin && url.pathname.endsWith("/members")) {
        // The first request only sees whether she is there
        const answer = await pass();
        if (await adminOf(mia, id) === "mia's kitchen") {
          network.setOffline(mia);
          throw new Error("connection reset");
        }
        return answer;
      }
      return undefined;
    });

    beforeEach(async () => {
      [miaKey, paulKey] = [await keyOf(jan, id, "mia's kitchen"), await keyOf(jan, id, "paul's kitchen")];
      loseMia();
    });

    it("stay one community: the list does not change until she is back", async () => {
      // Nobody hears it from her either
      network.setOffline(paul);
      network.setOffline(jan);
      expect(await statusAndError(await serverAction(jan, id, miaKey, "/make-admin"))).toEqual([502, "server_unreachable"]);
      network.setOffline(paul, false);
      network.setOffline(jan, false);
      expect(await statusAndError(await serverAction(jan, id, paulKey, "/make-admin"))).toEqual([409, "community_admin_changing"]);
      expect(await statusAndError(await serverAction(jan, id, paulKey, "", "DELETE"))).toEqual([409, "community_admin_changing"]);
      network.answerWith(undefined);
      network.setOffline(mia, false);
      expect((await serverAction(jan, id, paulKey, "/make-admin")).status).toBe(403);
      await network.settle();
      for (const server of [jan, mia, paul]) {
        expect(await adminOf(server, id)).toBe("mia's kitchen");
      }
    });

    it("finish leaving the next time it is asked for", async () => {
      network.setOffline(jan);
      expect((await leave(jan, id)).status).toBe(502);
      network.setOffline(jan, false);
      expect(inCommunity(jan)).toBe(1);
      expect((await leave(jan, id)).status).toBe(409);
      network.answerWith(undefined);
      network.setOffline(mia, false);
      expect((await leave(jan, id)).status).toBe(204);
      expect(inCommunity(jan)).toBe(0);
      await network.settle();
      expect(await membersOf(paul, id)).toEqual(["mia's kitchen", "paul's kitchen"]);
      expect(await adminOf(paul, id)).toBe("mia's kitchen");
    });

    it("keep the old admin when she is silent for an hour", async () => {
      [jan, paul].forEach((server) => network.setOffline(server));
      await serverAction(jan, id, miaKey, "/make-admin");
      [jan, paul].forEach((server) => network.setOffline(server, false));
      jan.ctx.communities.passingOn.get(id)!.failedAt! -= 61 * 60 * 1000;
      expect((await serverAction(jan, id, paulKey, "/make-admin")).status).toBe(200);
    });
  });

  it("keep the old admin when the new one does not answer", async () => {
    network.setOffline(mia);
    expect(await statusAndError(await serverAction(jan, id, await keyOf(jan, id, "mia's kitchen"), "/make-admin"))).toEqual([502, "server_unreachable"]);
    expect(await adminOf(jan, id)).toBe("jan's kitchen");
    // It never got the role, so nothing is open
    expect((await serverAction(jan, id, await keyOf(jan, id, "paul's kitchen"), "/make-admin")).status).toBe(200);
  });

  it("leave, and the others go on without them", async () => {
    expect((await leave(mia, id)).status).toBe(204);
    expect(inCommunity(mia)).toBe(0);
    await network.settle();
    expect(await membersOf(jan, id)).toEqual(["jan's kitchen", "paul's kitchen"]);
    expect(await membersOf(paul, id)).toEqual(["jan's kitchen", "paul's kitchen"]);
  });

  it("are taken off the list later when they left while the admin server was offline", async () => {
    network.setOffline(jan);
    expect((await leave(mia, id)).status).toBe(204);
    network.setOffline(jan, false);
    await network.settle();
    // It may be somebody who only just joined and has not stored the community yet
    expect(await membersOf(jan, id)).toHaveLength(3);
    joinedLongAgo(jan, id);
    await jan.ctx.communities.checkAll();
    expect(await membersOf(jan, id)).toEqual(["jan's kitchen", "paul's kitchen"]);
  });

  it("get the one that joined first as the admin when the admin server leaves", async () => {
    expect((await leave(jan, id)).status).toBe(204);
    expect(inCommunity(jan)).toBe(0);
    await network.settle();
    for (const server of [mia, paul]) {
      expect(await membersOf(server, id)).toEqual(["mia's kitchen", "paul's kitchen"]);
      expect(await adminOf(server, id)).toBe("mia's kitchen");
    }
  });

  it("do not lose the admin server while the next one is offline", async () => {
    network.setOffline(mia);
    expect(await statusAndError(await leave(jan, id))).toEqual([502, "server_unreachable"]);
    expect(await adminOf(jan, id)).toBe("jan's kitchen");
  });

  it("stay one community when the list changes while the admin role is being passed on", async () => {
    const lena = await network.add("lena");
    const link = await inviteLink(jan, id);
    const [miaKey, paulKey] = [await keyOf(jan, id, "mia's kitchen"), await keyOf(jan, id, "paul's kitchen")];
    const meanwhile: unknown[] = [];
    let asked = 0;
    network.answerWith(async (url) => {
      // The first request only sees whether she is there
      if (url.host === "mia.example.org" && url.pathname.endsWith("/members") && ++asked === 2) {
        network.answerWith(undefined);
        meanwhile.push(await statusAndError(await serverAction(jan, id, paulKey, "", "DELETE")), await statusAndError(await join(lena, link)));
      }
      return undefined;
    });
    expect((await serverAction(jan, id, miaKey, "/make-admin")).status).toBe(200);
    expect(meanwhile).toEqual([[409, "community_admin_changing"], [502, "server_unreachable"]]);
    await network.settle();
    for (const server of [jan, mia, paul]) {
      expect(await adminOf(server, id)).toBe("mia's kitchen");
      expect(await membersOf(server, id)).toHaveLength(3);
    }
  });

  it("give the admin server back what it signed after the backup it was restored from", async () => {
    const lena = await network.add("lena");
    const backup = jan.ctx.db.select().from(communities).get()!;
    await join(lena, await inviteLink(jan, id));
    await serverAction(jan, id, await keyOf(jan, id, "paul's kitchen"), "", "DELETE");
    jan.ctx.db.update(communities).set(backup).run();
    expect(await membersOf(jan, id)).toContain("paul's kitchen");
    await jan.ctx.communities.checkAll();
    expect(await membersOf(jan, id)).toEqual(["jan's kitchen", "lena's kitchen", "mia's kitchen"]);
  });

  it("are not forgotten by a change right after the start of a restored admin server", async () => {
    const lena = await network.add("lena");
    const backup = jan.ctx.db.select().from(communities).get()!;
    await join(lena, await inviteLink(jan, id));
    jan.ctx.db.update(communities).set(backup).run();
    jan.ctx.communities.start();
    expect((await serverAction(jan, id, await keyOf(jan, id, "paul's kitchen"), "", "DELETE")).status).toBe(200);
    expect(await membersOf(lena, id)).toEqual(["jan's kitchen", "lena's kitchen", "mia's kitchen"]);
    await jan.ctx.communities.stop();
  });

  it("are not forgotten either when none of them answered at the start", async () => {
    const lena = await network.add("lena");
    const backup = jan.ctx.db.select().from(communities).get()!;
    await join(lena, await inviteLink(jan, id));
    jan.ctx.db.update(communities).set(backup).run();
    [mia, paul, lena].forEach((server) => network.setOffline(server));
    jan.ctx.communities.start();
    await jan.ctx.communities.listsChecked("another one");
    [mia, paul, lena].forEach((server) => network.setOffline(server, false));
    expect((await serverAction(jan, id, await keyOf(jan, id, "paul's kitchen"), "", "DELETE")).status).toBe(200);
    expect(await membersOf(lena, id)).toEqual(["jan's kitchen", "lena's kitchen", "mia's kitchen"]);
    await jan.ctx.communities.stop();
  });

  it("follow the admin server again after its clock was wrong", async () => {
    const { list } = communityOrThrow(jan.ctx, id);
    const now = Math.floor(Date.now() / 1000);
    const signed = (change: Partial<typeof list>) => signMemberList(ownPeerKeys(jan.ctx), { ...list, ...change });
    // The lists from this test are all from this second
    [mia, paul].forEach((server) => server.ctx.db.update(communities).set(signed({ revision: now - 60 })).run());
    jan.ctx.db.update(communities).set(signed({ revision: now + 3 * 24 * 60 * 60, name: "From the future" })).run();
    await mia.ctx.communities.checkAll();
    expect((await communityOf(mia, id)).name).toBe("Family kitchen");
    await jan.ctx.communities.checkAll();
    expect((await communityOf(mia, id)).name).toBe("From the future");
    expect(communityOrThrow(jan.ctx, id).list.revision).toBeLessThan(now + 60);
  });

  it("tell a former admin server that was restored that the role passed on", async () => {
    const backup = jan.ctx.db.select().from(communities).get()!;
    await serverAction(jan, id, await keyOf(jan, id, "mia's kitchen"), "/make-admin");
    jan.ctx.db.update(communities).set(backup).run();
    expect(await adminOf(jan, id)).toBe("jan's kitchen");
    await jan.ctx.communities.checkAll();
    expect(await adminOf(jan, id)).toBe("mia's kitchen");
  });

  /** Another address with the key and the communities of a server */
  async function withDataOf(server: TestServer, name: string): Promise<TestServer> {
    const other = await network.add(name);
    other.ctx.db.delete(instanceSettings).run();
    other.ctx.db.insert(instanceSettings).values(server.ctx.db.select().from(instanceSettings).all()).run();
    other.ctx.db.insert(communities).values(server.ctx.db.select().from(communities).all()).run();
    return other;
  }

  const adminOriginAt = async (server: TestServer) => (await communityOf(server, id)).members.find(({ isAdmin }) => isAdmin)?.origin;

  it("learn a new address of the admin server", async () => {
    network.setOffline(jan);
    const moved = await withDataOf(jan, "new");
    await moved.ctx.communities.checkAll();
    expect(await adminOriginAt(mia)).toBe("https://new.example.org");
  });

  it("do not follow a copy of the admin server's data to another address", async () => {
    const copy = await withDataOf(jan, "copy");
    await copy.ctx.communities.checkAll();
    await network.settle();
    expect(await adminOriginAt(mia)).toBe("https://jan.example.org");
    expect(copy.logs.some(({ level, message }) => level === "warn" && message.includes("https://jan.example.org"))).toBe(true);
  });

  it("are asked in the next community they share when one of them left the first", async () => {
    await connect(network, [jan, mia], "Pizza friends");
    await createPublicRecipe(mia.app, mia.admin, "Pho");
    network.setOffline(jan);
    await leave(mia, id);
    network.setOffline(jan, false);
    await jan.ctx.communities.checkAll();
    expect((await discover(jan, jan.admin)).items.map(({ title }) => title)).toEqual(["Pho"]);
  });

  it("are found at their new address when only one of two communities has it", async () => {
    // Mia moves, and only Paul's community learns the new address: Jan's admin server is not asked
    const other = await connect(network, [paul, jan, mia], "Pizza friends");
    const moved = await withDataOf(mia, "new");
    await createPublicRecipe(moved.app, moved.admin, "Pho");
    network.setOffline(mia);
    expect((await join(moved, await inviteLink(paul, other))).status).toBe(201);
    await jan.ctx.communities.checkAll();
    expect((await communityOf(jan, id)).members.map(({ origin }) => origin)).toContain("https://mia.example.org");
    expect((await discover(jan, jan.admin)).items.map(({ title }) => title)).toEqual(["Pho"]);
    expect((await communityOf(jan, other)).members.find(({ origin }) => origin === "https://new.example.org")?.failingSince).toBeNull();
  });

  it("no longer show recipes of one that left without the admin server knowing", async () => {
    await createPublicRecipe(mia.app, mia.admin, "Pho");
    await network.settle();
    network.setOffline(jan);
    await leave(mia, id);
    joinedLongAgo(paul, id);
    expect((await discover(paul, paul.admin)).items).toHaveLength(1);
    await paul.ctx.communities.checkAll();
    expect((await discover(paul, paul.admin)).items).toEqual([]);
    expect((await communityOf(paul, id)).members.find(({ name }) => name === "mia's kitchen")!.failingSince).not.toBeNull();
  });

  it("go on without a list that cannot be read", async () => {
    mia.ctx.db.update(communities).set({ list: "{}" }).run();
    expect((await jsonOf(await callAt(mia, mia.admin, "/admin/communities"))).items).toEqual([]);
    await mia.ctx.communities.checkAll();
    expect((await callAt(mia, mia.admin, "/discover?from=everywhere")).status).toBe(200);
  });

  it("show since when one does not answer, and when one needs an update", async () => {
    await createPublicRecipe(mia.app, mia.admin, "Pho");
    await network.settle();
    const memberAt = async (name: string) => (await communityOf(jan, id)).members.find((member) => member.name === name);
    expect(await memberAt("mia's kitchen")).toMatchObject({ recipeCount: 1, failingSince: null, needsUpdate: false });
    network.setOffline(mia);
    await jan.ctx.communities.checkAll();
    const { failingSince } = (await memberAt("mia's kitchen"))!;
    expect(failingSince).not.toBeNull();
    await jan.ctx.communities.checkAll();
    expect(await memberAt("mia's kitchen")).toMatchObject({ failingSince, recipeCount: 1 });
    network.setOffline(mia, false);
    network.answerWith((url) => (url.host === "mia.example.org" ? Response.json({ protocol: 2, everything: "new" }) : undefined));
    await jan.ctx.communities.checkAll();
    expect(await memberAt("mia's kitchen")).toMatchObject({ needsUpdate: true, recipeCount: 1 });
    expect((await memberAt("mia's kitchen"))!.failingSince).not.toBeNull();
    network.answerWith(undefined);
    await jan.ctx.communities.checkAll();
    expect(await memberAt("mia's kitchen")).toMatchObject({ needsUpdate: false, failingSince: null });
  });

  it("show a new name of a server without a new list", async () => {
    await callAt(mia, mia.admin, "/admin/settings", { method: "PATCH", body: { instanceName: "Mia and friends" } });
    await network.settle();
    expect(await membersOf(paul, id)).toEqual(["Mia and friends", "jan's kitchen", "paul's kitchen"]);
  });
});

describe("requests of servers", () => {
  it("are refused without a signature, and from a server that is no member", async () => {
    const id = await connect(network, [jan, mia]);
    await createPublicRecipe(jan.app, jan.admin, "Ramen");
    expect((await callAt(jan, jan.admin, "/peer/recipes")).status).toBe(401);
    const stranger = await network.add("stranger");
    const to = { key: ownPeerKeys(jan.ctx).publicKey, origin: jan.origin, communityId: id };
    const ask = stranger.ctx.communities.transport.ask(to, { path: "/recipes" }, peerOverviewSchema);
    await expect(ask).rejects.toMatchObject({ code: "community_unknown" });
    // The names and addresses of the members are for those who are, or were, in it
    await expect(stranger.ctx.communities.transport.ask(to, { path: "/members" }, peerListsSchema)).rejects.toMatchObject({ code: "community_unknown" });
  });

  it("do not reach somebody else at an address that the admin of another community made up", async () => {
    const evil = await network.add("evil");
    const attacker = await network.add("attacker");
    const evilId = await connect(network, [evil, jan], "Evil");
    await connect(network, [jan, mia]);
    const recipe = await createPublicRecipe(mia.app, mia.admin, "Pho");
    const community = communityOrThrow(evil.ctx, evilId);
    const miaKey = ownPeerKeys(mia.ctx).publicKey;
    changeList(evil.ctx, community, { members: [...community.list.members, { key: miaKey, origin: attacker.origin, name: "Mia", joinedAt: new Date().toISOString() }] });
    await distribute(evil.ctx, evilId);
    expect((await communityOf(jan, evilId)).members.map(({ origin }) => origin)).toContain(attacker.origin);
    network.answerWith((url) => (url.origin === attacker.origin ? Response.json({ protocol: 1, name: "Mia", recipes: [] }) : undefined));
    await jan.ctx.communities.checkAll();
    expect((await discover(jan, jan.admin)).items.map(({ title }) => title)).toEqual(["Pho"]);
    expect((await callAt(jan, jan.admin, `/communities/servers/${miaKey}/recipes/${recipe.id}`)).status).toBe(200);
    network.requests.length = 0;
    expect((await callAt(jan, jan.admin, `/communities/servers/${miaKey}/recipes/${recipe.id}/report`, { body: { reason: "spam", note: "Private words" } })).status).toBe(204);
    expect(network.requests.filter((request) => request.endsWith("/reports"))).toEqual(["POST mia.example.org/reports"]);
  });

  it("never hand on recipes of a third server, also when it is in another community", async () => {
    const paul = await network.add("paul");
    await createPublicRecipe(paul.app, paul.admin, "Secret of Paul");
    await connect(network, [jan, mia], "Family kitchen");
    await connect(network, [jan, paul], "Pizza friends");
    expect((await discover(jan, jan.admin)).items.map(({ title }) => title)).toEqual(["Secret of Paul"]);
    expect((await discover(mia, mia.admin)).items).toEqual([]);
  });
});
