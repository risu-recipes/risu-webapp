import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { calendarFeeds, householdMembers, households, mealPlanEntries, user as userTable } from "../db/schema";
import { deleteAccount } from "../lib/auth/accounts";
import { hashToken } from "../lib/invites/invites";
import { encryptToken } from "../lib/mealPlan/feedToken";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

function start(env: Record<string, string> = {}) {
  test = createTestContext(env);
  app = createApp(test.ctx);
}

beforeEach(() => start());

afterEach(() => {
  test.cleanup();
});

type TestUser = Awaited<ReturnType<typeof createTestUser>>;

const plan = (user: TestUser, path: string, method = "GET", body?: unknown) => request(app, `/api/v1/meal-plan${path}`, { method, body, cookie: user.cookie });
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function setup() {
  await createTestUser(test.ctx, { role: "admin" });
  return { alice: await createTestUser(test.ctx), bob: await createTestUser(test.ctx) };
}

async function enableFeed(user: TestUser) {
  const response = await plan(user, "/calendar-feed", "POST");
  expect(response.status).toBe(201);
  const { url } = (await jsonOf(response)) as { url: string };
  return { url, path: new URL(url).pathname };
}

const fetchFeed = (path: string, headers?: Record<string, string>) => request(app, path, { headers });

async function slots(user: TestUser) {
  const view = await jsonOf(await plan(user, `?from=${day(0)}&to=${day(0)}`));
  return Object.fromEntries(view.plan.slots.map((slot: { key: string; id: string }) => [slot.key, slot.id])) as Record<string, string>;
}

async function addEntry(user: TestUser, date: string, slotId: string, content: Record<string, unknown>) {
  const response = await plan(user, "/entries", "POST", { date, slotId, ...content });
  expect(response.status).toBe(201);
  return (await jsonOf(response)) as { id: string };
}

async function createRecipe(user: TestUser, overrides: Record<string, unknown> = {}) {
  const response = await request(app, "/api/v1/recipes", { method: "POST", cookie: user.cookie, body: { title: "Soup", language: "en", ...overrides } });
  expect(response.status).toBe(201);
  return (await jsonOf(response)) as { id: string };
}

interface Event {
  [name: string]: string;
}

/** A tiny ICS reader: unfolds lines, checks the frame and returns the events with unescaped values */
function parseIcs(text: string): { calendar: Record<string, string>; events: Event[] } {
  expect(text.endsWith("\r\n")).toBe(true);
  const lines = text.slice(0, -2).split("\r\n").reduce<string[]>((all, line) => {
    expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    if (line.startsWith(" ")) {
      all[all.length - 1] += line.slice(1);
    } else {
      all.push(line);
    }
    return all;
  }, []);
  expect(lines[0]).toBe("BEGIN:VCALENDAR");
  expect(lines.at(-1)).toBe("END:VCALENDAR");
  const unescape = (value: string) => value.replace(/\\([n,;\\])/gi, (_, char: string) => (char.toLowerCase() === "n" ? "\n" : char));
  const calendar: Record<string, string> = {};
  const events: Event[] = [];
  let current: Event | null = null;
  for (const line of lines.slice(1, -1)) {
    if (line === "BEGIN:VEVENT") {
      current = {};
    } else if (line === "END:VEVENT") {
      events.push(current as Event);
      current = null;
    } else {
      const colon = line.indexOf(":");
      const name = line.slice(0, colon).split(";")[0];
      (current ?? calendar)[name] = unescape(line.slice(colon + 1));
    }
  }
  return { calendar, events };
}

describe("feed link lifecycle", () => {
  it("is off at first, created with a link that stays visible, renewed (old link dies) and switched off", async () => {
    const { alice } = await setup();
    expect(await jsonOf(await plan(alice, "/calendar-feed"))).toEqual({ enabled: false, url: null, createdAt: null });
    const first = await enableFeed(alice);
    expect(first.url).toMatch(/^https:\/\/recipes\.example\.com\/api\/v1\/calendar\/[\w-]{43}\.ics$/);
    expect(await jsonOf(await plan(alice, "/calendar-feed"))).toMatchObject({ enabled: true, url: first.url });
    expect((await fetchFeed(first.path)).status).toBe(200);

    const second = await enableFeed(alice);
    expect(second.path).not.toBe(first.path);
    expect((await fetchFeed(first.path)).status).toBe(404);
    expect((await fetchFeed(second.path)).status).toBe(200);

    expect((await plan(alice, "/calendar-feed", "DELETE")).status).toBe(204);
    expect((await fetchFeed(second.path)).status).toBe(404);
    expect((await jsonOf(await plan(alice, "/calendar-feed"))).enabled).toBe(false);
  });

  it("stores the token only hashed and encrypted, and the link still works after it was read again", async () => {
    const { alice } = await setup();
    const { url, path } = await enableFeed(alice);
    const token = path.split("/").pop()!.replace(".ics", "");
    const row = test.ctx.db.select().from(calendarFeeds).get()!;
    expect(row.tokenHash).toBe(hashToken(token));
    expect(row.tokenCipher).not.toContain(token);
    expect(((await jsonOf(await plan(alice, "/calendar-feed"))) as { url: string }).url).toBe(url);
    expect((await fetchFeed(path)).status).toBe(200);
  });

  it("counts a feed made under another auth secret as off, and its link as dead, until a new one is made", async () => {
    const { alice } = await setup();
    const { path } = await enableFeed(alice);
    const token = path.split("/").pop()!.replace(".ics", "");
    test.ctx.db.update(calendarFeeds).set({ tokenCipher: encryptToken("another secret ".repeat(3), token) }).run();
    expect(await jsonOf(await plan(alice, "/calendar-feed"))).toEqual({ enabled: false, url: null, createdAt: null });
    expect((await fetchFeed(path)).status).toBe(404);
    const fresh = await enableFeed(alice);
    expect((await fetchFeed(fresh.path)).status).toBe(200);
    expect((await fetchFeed(path)).status).toBe(404);
    expect(((await jsonOf(await plan(alice, "/calendar-feed"))) as { url: string }).url).toBe(fresh.url);
  });

  it("needs a signed-in, active user to manage the link", async () => {
    await setup();
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await request(app, "/api/v1/meal-plan/calendar-feed")).status).toBe(401);
    expect((await request(app, "/api/v1/meal-plan/calendar-feed", { method: "POST" })).status).toBe(401);
    expect((await plan(banned, "/calendar-feed", "POST")).status).toBe(403);
  });

  it("answers 404 for unknown tokens, a missing .ics and anything else", async () => {
    const { alice } = await setup();
    const { path } = await enableFeed(alice);
    for (const bad of ["/api/v1/calendar/nope.ics", path.replace(".ics", ""), "/api/v1/calendar/.ics", "/api/v1/calendar/x"]) {
      expect((await fetchFeed(bad)).status).toBe(404);
    }
  });
});

describe("the feed", () => {
  it("is a valid calendar with one all-day event per entry in the window", async () => {
    const { alice } = await setup();
    const s = await slots(alice);
    const recipe = await createRecipe(alice, { title: "Soup, with; commas" });
    const planned = await addEntry(alice, day(1), s.dinner, { recipeId: recipe.id, servings: 6, note: "line one\nline two" });
    const manual = await addEntry(alice, day(2), s.lunch, { title: "Leftovers; maybe" });
    await addEntry(alice, day(-8), s.lunch, { title: "Too old" });
    await addEntry(alice, day(29), s.lunch, { title: "Too far" });
    await addEntry(alice, day(-7), s.breakfast, { title: "Oldest" });
    await addEntry(alice, day(28), s.breakfast, { title: "Furthest" });
    const { path } = await enableFeed(alice);
    const response = await fetchFeed(path);
    expect(response.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("private, max-age=300");
    const { calendar, events } = parseIcs(await response.text());
    expect(calendar).toMatchObject({ "VERSION": "2.0", "X-WR-CALNAME": "Meal plan", "X-WR-TIMEZONE": "UTC" });
    expect(events.map((event) => event.SUMMARY)).toEqual(["Breakfast: Oldest", "Dinner: Soup, with; commas", "Lunch: Leftovers; maybe", "Breakfast: Furthest"]);
    const soup = events.find((event) => event.UID.startsWith(planned.id));
    expect(soup).toMatchObject({ DTSTART: day(1).replaceAll("-", ""), URL: `https://recipes.example.com/recipe/${recipe.id}` });
    expect(soup?.DESCRIPTION).toBe(`Servings: 6\nline one\nline two\nhttps://recipes.example.com/recipe/${recipe.id}`);
    expect(soup?.DTSTAMP).toMatch(/^\d{8}T\d{6}Z$/);
    expect(events.find((event) => event.UID.startsWith(manual.id))).toMatchObject({ SUMMARY: "Lunch: Leftovers; maybe" });
    expect(events.find((event) => event.UID.startsWith(manual.id))?.URL).toBeUndefined();
  });

  it("keeps UIDs stable across edits and moves, and the body stable while nothing changes", async () => {
    const { alice } = await setup();
    const s = await slots(alice);
    const entry = await addEntry(alice, day(1), s.dinner, { title: "Soup" });
    const { path } = await enableFeed(alice);
    const first = await (await fetchFeed(path)).text();
    expect(await (await fetchFeed(path)).text()).toBe(first);
    await plan(alice, `/entries/${entry.id}`, "PATCH", { note: "x", date: day(3) });
    const second = parseIcs(await (await fetchFeed(path)).text());
    expect(second.events).toHaveLength(1);
    expect(second.events[0].UID).toBe(parseIcs(first).events[0].UID);
    expect(second.events[0].DTSTART).toBe(day(3).replaceAll("-", ""));
  });

  it("gives a changed event a newer DTSTAMP and a higher SEQUENCE, so calendar apps update it", async () => {
    const { alice } = await setup();
    const s = await slots(alice);
    const entry = await addEntry(alice, day(1), s.dinner, { title: "Soup" });
    const { path } = await enableFeed(alice);
    const before = parseIcs(await (await fetchFeed(path)).text()).events[0];
    expect(before.SEQUENCE).toBe("0");
    expect(before["LAST-MODIFIED"]).toBe(before.DTSTAMP);
    // Pretend the entry was made a minute ago, so the edit lands in a later second
    const created = new Date(Date.now() - 60_000);
    test.ctx.db.update(mealPlanEntries).set({ createdAt: created, updatedAt: created }).where(eq(mealPlanEntries.id, entry.id)).run();
    const old = parseIcs(await (await fetchFeed(path)).text()).events[0];
    await plan(alice, `/entries/${entry.id}`, "PATCH", { note: "with bread" });
    const after = parseIcs(await (await fetchFeed(path)).text()).events[0];
    expect(after.DTSTAMP > old.DTSTAMP).toBe(true);
    expect(Number(after.SEQUENCE)).toBeGreaterThan(Number(old.SEQUENCE));
  });

  it("speaks the feed owner's language", async () => {
    const { alice, bob } = await setup();
    test.ctx.db.update(userTable).set({ locale: "de-DE" }).where(eq(userTable.id, alice.id)).run();
    const s = await slots(alice);
    await addEntry(alice, day(1), s.dinner, { title: "Suppe", servings: 2.5 });
    const german = parseIcs(await (await fetchFeed((await enableFeed(alice)).path)).text());
    expect(german.calendar["X-WR-CALNAME"]).toBe("Essensplan");
    expect(german.events[0]).toMatchObject({ SUMMARY: "Abendessen: Suppe", DESCRIPTION: "Portionen: 2,5" });
    test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: alice.id }).run();
    test.ctx.db.insert(householdMembers).values([{ householdId: "h", userId: alice.id }, { householdId: "h", userId: bob.id }]).run();
    const english = parseIcs(await (await fetchFeed((await enableFeed(bob)).path)).text());
    expect(english.calendar["X-WR-CALNAME"]).toBe("Home meal plan");
    expect(parseIcs(await (await fetchFeed((await enableFeed(alice)).path)).text()).calendar["X-WR-CALNAME"]).toBe("Essensplan von Home");
  });

  it("folds long titles at 75 octets", async () => {
    const { alice } = await setup();
    const s = await slots(alice);
    await addEntry(alice, day(1), s.dinner, { title: `${"Ärtsoppa ".repeat(20)}`.trim() });
    const { path } = await enableFeed(alice);
    const text = await (await fetchFeed(path)).text();
    expect(text.split("\r\n").some((line) => line.startsWith(" "))).toBe(true);
    expect(parseIcs(text).events[0].SUMMARY).toBe(`Dinner: ${"Ärtsoppa ".repeat(20)}`.trim());
  });

  it("leaves out recipes the token owner cannot read and cleared slots", async () => {
    const { alice, bob } = await setup();
    test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: alice.id }).run();
    test.ctx.db.insert(householdMembers).values([{ householdId: "h", userId: alice.id }, { householdId: "h", userId: bob.id }]).run();
    const s = await slots(alice);
    const visible = await createRecipe(alice, { title: "Shared", visibility: "household" });
    const hidden = await createRecipe(alice, { title: "Hidden", visibility: "household" });
    await addEntry(alice, day(1), s.dinner, { recipeId: visible.id });
    await addEntry(alice, day(2), s.dinner, { recipeId: hidden.id });
    const cleared = await addEntry(alice, day(3), s.dinner, { title: "Cleared" });
    await plan(alice, `/entries/${cleared.id}`, "DELETE");
    await request(app, `/api/v1/recipes/${hidden.id}`, { method: "PUT", cookie: alice.cookie, body: { title: "Hidden", language: "en", visibility: "private" } });
    const { path } = await enableFeed(bob);
    const { calendar, events } = parseIcs(await (await fetchFeed(path)).text());
    expect(calendar["X-WR-CALNAME"]).toBe("Home meal plan");
    expect(events.map((event) => event.SUMMARY)).toEqual(["Dinner: Shared"]);
    await request(app, `/api/v1/recipes/${visible.id}`, { method: "DELETE", cookie: alice.cookie });
    expect(parseIcs(await (await fetchFeed(path)).text()).events).toEqual([]);
  });

  it("shows the plan the user currently sees: household while in it, their own after leaving", async () => {
    const { alice, bob } = await setup();
    const own = await slots(alice);
    await addEntry(alice, day(1), own.dinner, { title: "Mine alone" });
    const { path } = await enableFeed(alice);
    test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: bob.id }).run();
    test.ctx.db.insert(householdMembers).values([{ householdId: "h", userId: alice.id }, { householdId: "h", userId: bob.id }]).run();
    expect(parseIcs(await (await fetchFeed(path)).text()).events).toEqual([]);
    const shared = await slots(bob);
    await addEntry(bob, day(1), shared.dinner, { title: "Together" });
    expect(parseIcs(await (await fetchFeed(path)).text()).events.map((event) => event.SUMMARY)).toEqual(["Dinner: Together"]);
    test.ctx.db.delete(householdMembers).where(eq(householdMembers.userId, alice.id)).run();
    expect(parseIcs(await (await fetchFeed(path)).text()).events.map((event) => event.SUMMARY)).toEqual(["Dinner: Mine alone"]);
  });

  it("names the plan's time zone", async () => {
    const { alice } = await setup();
    test.ctx.db.update(userTable).set({ timezone: "Pacific/Kiritimati" }).where(eq(userTable.id, alice.id)).run();
    const { path } = await enableFeed(alice);
    expect(parseIcs(await (await fetchFeed(path)).text()).calendar["X-WR-TIMEZONE"]).toBe("Pacific/Kiritimati");
  });

  it("names the manager's time zone for a household's plan", async () => {
    const { alice, bob } = await setup();
    test.ctx.db.insert(households).values({ id: "h", name: "Home", managerUserId: alice.id }).run();
    test.ctx.db.insert(householdMembers).values([{ householdId: "h", userId: alice.id }, { householdId: "h", userId: bob.id }]).run();
    test.ctx.db.update(userTable).set({ timezone: "Asia/Tokyo" }).where(eq(userTable.id, alice.id)).run();
    test.ctx.db.update(userTable).set({ timezone: "America/New_York" }).where(eq(userTable.id, bob.id)).run();
    const { path } = await enableFeed(bob);
    expect(parseIcs(await (await fetchFeed(path)).text()).calendar["X-WR-TIMEZONE"]).toBe("Asia/Tokyo");
  });

  it("is an empty calendar for someone who never used the plan", async () => {
    const { alice } = await setup();
    const { path } = await enableFeed(alice);
    expect(parseIcs(await (await fetchFeed(path)).text()).events).toEqual([]);
    expect(test.ctx.db.select().from(mealPlanEntries).all()).toEqual([]);
  });
});

describe("who can read the feed", () => {
  it("answers 404 for a banned user, and again 200 once the ban ends", async () => {
    const { alice } = await setup();
    const { path } = await enableFeed(alice);
    test.ctx.db.update(userTable).set({ banned: true }).where(eq(userTable.id, alice.id)).run();
    expect((await fetchFeed(path)).status).toBe(404);
    test.ctx.db.update(userTable).set({ banned: true, banExpires: new Date(Date.now() - 1000) }).where(eq(userTable.id, alice.id)).run();
    expect((await fetchFeed(path)).status).toBe(200);
  });

  it("answers 404 once the account is deleted", async () => {
    const { alice } = await setup();
    const { path } = await enableFeed(alice);
    await deleteAccount(test.ctx, alice.id);
    expect((await fetchFeed(path)).status).toBe(404);
    expect(test.ctx.db.select().from(calendarFeeds).all()).toEqual([]);
  });
});

describe("caching and limits", () => {
  it("answers 304 to a matching ETag and 200 with a new one after a change", async () => {
    const { alice } = await setup();
    const s = await slots(alice);
    const { path } = await enableFeed(alice);
    const first = await fetchFeed(path);
    const etag = first.headers.get("etag")!;
    expect(etag).toMatch(/^"[0-9a-f]{32}"$/);
    const again = await fetchFeed(path, { "if-none-match": etag });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe("");
    expect(again.headers.get("etag")).toBe(etag);
    expect((await fetchFeed(path, { "if-none-match": `"stale", W/${etag}` })).status).toBe(304);
    await addEntry(alice, day(1), s.dinner, { title: "Soup" });
    const changed = await fetchFeed(path, { "if-none-match": etag });
    expect(changed.status).toBe(200);
    expect(changed.headers.get("etag")).not.toBe(etag);
  });

  it("limits requests per client address", async () => {
    test.cleanup();
    start({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    const { alice } = await setup();
    const { path } = await enableFeed(alice);
    const statuses: number[] = [];
    for (let index = 0; index < 31; index++) {
      statuses.push((await request(app, path, { peerIp: "203.0.113.9" })).status);
    }
    expect(statuses.slice(0, 30).every((status) => status === 200)).toBe(true);
    expect(statuses[30]).toBe(429);
  });
});
