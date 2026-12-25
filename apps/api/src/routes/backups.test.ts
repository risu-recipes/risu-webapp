import type { Backup } from "@risu/shared/backup";
import type { TestUser } from "../test/authHelpers";
import { existsSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { backupDirOf, createBackup } from "../lib/backups/backups";
import { rateLimits } from "../lib/http/rateLimits";
import { appVersion } from "../lib/version";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { pretendFreeSpace } from "../test/diskSpace";
import { restoreClock, tick } from "../test/timing";

afterEach(restoreClock);

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

const base = "/api/v1/admin/backups";

async function setup() {
  const admin = await createTestUser(test.ctx, { role: "admin" });
  const user = await createTestUser(test.ctx);
  return { admin, user };
}

const create = (user?: TestUser) => request(app, base, { method: "POST", cookie: user?.cookie });
const list = async (user: TestUser) => (await jsonOf(await request(app, base, { cookie: user.cookie }))).backups as Backup[];

describe("access", () => {
  it("answers 401 to visitors, 403 to users and banned admins", async () => {
    const { admin } = await setup();
    const banned = await createTestUser(test.ctx, { role: "admin", banned: true });
    const user = await createTestUser(test.ctx);
    const { name } = await createBackup(test.ctx);
    for (const [who, status] of [[undefined, 401], [user, 403], [banned, 403]] as const) {
      const calls = [
        request(app, base, { cookie: who?.cookie }),
        create(who),
        request(app, `${base}/${name}`, { cookie: who?.cookie }),
        request(app, `${base}/${name}`, { method: "DELETE", cookie: who?.cookie }),
        request(app, `${base}/${name}/restore`, { method: "POST", cookie: who?.cookie }),
        request(app, `${base}/settings`, { method: "PATCH", cookie: who?.cookie, body: { scheduled: false } }),
      ];
      expect((await Promise.all(calls)).map((response) => response.status)).toEqual(calls.map(() => status));
    }
    expect(await list(admin)).toHaveLength(1);
  });
});

const defaults = { scheduled: true, schedule: { every: "day", time: "03:00" }, scheduledKeep: 7, beforeUpdate: true, updateKeep: 5 };

describe("backup settings", () => {
  const change = (user: TestUser, body: unknown) => request(app, `${base}/settings`, { method: "PATCH", cookie: user.cookie, body });

  it("come with the list and the time zone of the server", async () => {
    test.cleanup();
    test = createTestContext({ TZ: "Europe/Berlin" });
    app = createApp(test.ctx);
    const { admin } = await setup();
    expect(await jsonOf(await request(app, base, { cookie: admin.cookie }))).toEqual({ backups: [], settings: defaults, timeZone: "Europe/Berlin" });
  });

  it("change one by one, and the log says who changed what", async () => {
    const { admin } = await setup();
    const schedule = { every: "week", weekdays: [1, 4], time: "03:00" };
    expect(await jsonOf(await change(admin, { schedule }))).toEqual({ settings: { ...defaults, schedule }, timeZone: "UTC" });
    const response = await change(admin, { scheduledKeep: 3, beforeUpdate: false });
    expect(response.status).toBe(200);
    expect((await jsonOf(await request(app, base, { cookie: admin.cookie }))).settings).toEqual({ ...defaults, schedule, scheduledKeep: 3, beforeUpdate: false });
    expect(test.logs.find((entry) => entry.message === "Changed the backup settings")?.fields).toMatchObject({ actorId: admin.id, changes: { schedule } });
  });

  it.each([{}, { scheduledKeep: 0 }, { schedule: { every: "hours", hours: 5, time: "03:00" } }, { unknown: true }])("refuse %j", async (body) => {
    const { admin } = await setup();
    expect((await change(admin, body)).status).toBe(400);
    expect((await jsonOf(await request(app, base, { cookie: admin.cookie }))).settings).toEqual(defaults);
  });
});

describe("POST /admin/backups/:name/restore", () => {
  let restarts: number;

  beforeEach(() => {
    restarts = 0;
    test.ctx.restart = (beforeClosing) => {
      restarts++;
      beforeClosing?.();
    };
  });

  const restore = (user: TestUser, name: string) => request(app, `${base}/${name}/restore`, { method: "POST", cookie: user.cookie });

  it("answers with the backup, copies the current state and restarts", async () => {
    const { admin } = await setup();
    const { name } = await createBackup(test.ctx);
    const response = await restore(admin, name);
    expect(response.status).toBe(202);
    const { backup } = await jsonOf(response);
    expect(backup).toMatchObject({ name, kind: "manual" });
    expect((await list(admin)).map((entry) => entry.kind).toSorted()).toEqual(["manual", "restore"]);
    expect(restarts).toBe(1);
  });

  it("does not restart for a backup it cannot use or does not have", async () => {
    const { admin } = await setup();
    const { name } = await createBackup(test.ctx);
    writeFileSync(join(backupDirOf(test.ctx.config), name), "damaged");
    const response = await restore(admin, name);
    expect(response.status).toBe(422);
    expect(await jsonOf(response)).toMatchObject({ error: "backup_unreadable" });
    expect((await restore(admin, "backup-missing.db")).status).toBe(404);
    expect((await restore(admin, "..%2Frisu.db")).status).toBe(404);
    expect(restarts).toBe(0);
  });
});

describe("POST /admin/backups", () => {
  it("writes a consistent copy that opens and holds the data", async () => {
    const { admin, user } = await setup();
    const response = await create(admin);
    expect(response.status).toBe(201);
    const { backup } = await jsonOf(response);
    expect(backup.kind).toBe("manual");
    expect(backup.name).toMatch(/^backup-.*\.db$/);
    expect(backup.version).toBe(appVersion);
    expect(backup.sizeBytes).toBeGreaterThan(0);

    const copy = new Database(join(backupDirOf(test.ctx.config), backup.name), { readonly: true });
    try {
      expect(copy.query("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
      const emails = (copy.query("SELECT email FROM user").all() as { email: string }[]).map((row) => row.email);
      expect(emails).toContain(user.email);
    } finally {
      copy.close();
    }
  });

  it("leaves no temporary file behind", async () => {
    const { admin } = await setup();
    await create(admin);
    expect(readdirSync(backupDirOf(test.ctx.config)).some((name) => name.endsWith(".tmp"))).toBe(false);
  });

  it("refuses while the disk is nearly full", async () => {
    const { admin } = await setup();
    const space = pretendFreeSpace(100);
    try {
      const response = await create(admin);
      expect(response.status).toBe(507);
      expect(await jsonOf(response)).toMatchObject({ error: "storage_full" });
    } finally {
      space.mockRestore();
    }
    expect(await list(admin)).toEqual([]);
  });

  it("removes the half-written copy when the backup fails", async () => {
    const failing = {
      ...test.ctx,
      db: {
        $client: {
          query: (sql: string) => test.ctx.db.$client.query(sql),
          run: (_sql: string, [path]: string[]) => {
            writeFileSync(path, "half a database");
            throw new Error("disk full");
          },
        },
      } as unknown as typeof test.ctx.db,
    };
    await expect(createBackup(failing)).rejects.toThrow("disk full");
    expect(readdirSync(backupDirOf(test.ctx.config))).toEqual([]);
    expect((await createBackup(test.ctx)).kind).toBe("manual");
  });

  it("answers 409 while another backup runs", async () => {
    const { admin } = await setup();
    let release = () => {};
    const running = createBackup(test.ctx, { pause: () => new Promise<void>((resolve) => (release = resolve)) });
    expect((await create(admin)).status).toBe(409);
    release();
    await running;
    expect((await create(admin)).status).toBe(201);
  });

  it("is rate limited", async () => {
    test.cleanup();
    test = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    app = createApp(test.ctx);
    const { admin } = await setup();
    const statuses: number[] = [];
    for (let index = 0; index <= rateLimits.backupCreate.max; index++) {
      statuses.push((await request(app, base, { method: "POST", cookie: admin.cookie, peerIp: "203.0.113.9" })).status);
      // Distinct timestamps, so no backup trips over a file of the same millisecond
      tick(10);
    }
    expect(statuses.slice(0, -1).every((status) => status === 201)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });
});

describe("GET /admin/backups", () => {
  it("lists manual and automatic copies, newest first, ignoring other files", async () => {
    const { admin } = await setup();
    const dir = backupDirOf(test.ctx.config);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "pre-migration-2020-01-01T00-00-00-000Z-v3.db"), "old");
    writeFileSync(join(dir, "notes.txt"), "x");
    writeFileSync(join(dir, "backup-partial.db.tmp"), "x");
    mkdirSync(join(dir, "backup-folder.db"));
    const { name } = await createBackup(test.ctx);
    const backups = await list(admin);
    expect(backups.map((backup) => [backup.name, backup.kind])).toEqual([
      [name, "manual"],
      ["pre-migration-2020-01-01T00-00-00-000Z-v3.db", "auto"],
    ]);
    expect(backups[1]).toMatchObject({ sizeBytes: 3, version: null });
    expect(new Date(backups[0].createdAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it("is empty without a backup folder", async () => {
    const { admin } = await setup();
    expect(await list(admin)).toEqual([]);
  });
});

describe("GET /admin/backups/:name", () => {
  it("streams the file as a download", async () => {
    const { admin } = await setup();
    const { name } = await createBackup(test.ctx);
    const response = await request(app, `${base}/${name}`, { cookie: admin.cookie });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toBe(`attachment; filename="${name}"`);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(Number(response.headers.get("content-length"))).toBe(bytes.length);
    expect(new TextDecoder().decode(bytes.slice(0, 15))).toBe("SQLite format 3");
  });

  it("downloads automatic copies too", async () => {
    const { admin } = await setup();
    const dir = backupDirOf(test.ctx.config);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "pre-migration-x-v1.db"), "abc");
    expect(await (await request(app, `${base}/pre-migration-x-v1.db`, { cookie: admin.cookie })).text()).toBe("abc");
  });

  it("answers 404 for unknown names and path tricks", async () => {
    const { admin } = await setup();
    writeFileSync(join(test.dataDir, "secret.db"), "top secret");
    writeFileSync(join(test.dataDir, "backup-outside.db"), "outside");
    mkdirSync(backupDirOf(test.ctx.config), { recursive: true });
    symlinkSync(join(test.dataDir, "backup-outside.db"), join(backupDirOf(test.ctx.config), "backup-link.db"));
    const names = [
      "nope.db",
      "backup-missing.db",
      "risu.db",
      "..%2Fsecret.db",
      "..%2F..%2Fetc%2Fpasswd",
      "backup-..%2F..%2Fsecret.db",
      "%2E%2E%2Fsecret.db",
      "backup-%2e%2e.db",
      "backup-a%5Cb.db",
      "backup-%00.db",
      "backup-link.db",
    ];
    for (const name of names) {
      const response = await request(app, `${base}/${name}`, { cookie: admin.cookie });
      expect([name, response.status]).toEqual([name, 404]);
      expect(await response.text()).not.toContain("secret");
    }
  });
});

describe("DELETE /admin/backups/:name", () => {
  it("removes the file", async () => {
    const { admin } = await setup();
    const { name } = await createBackup(test.ctx);
    expect((await request(app, `${base}/${name}`, { method: "DELETE", cookie: admin.cookie })).status).toBe(204);
    expect(existsSync(join(backupDirOf(test.ctx.config), name))).toBe(false);
    expect((await request(app, `${base}/${name}`, { method: "DELETE", cookie: admin.cookie })).status).toBe(404);
  });

  it("never deletes outside the backup folder", async () => {
    const { admin } = await setup();
    const outside = join(test.dataDir, "backup-outside.db");
    writeFileSync(outside, "x");
    for (const name of ["..%2Fbackup-outside.db", "backup-..%2Fbackup-outside.db", "risu.db"]) {
      expect((await request(app, `${base}/${name}`, { method: "DELETE", cookie: admin.cookie })).status).toBe(404);
    }
    expect(existsSync(outside)).toBe(true);
    expect(existsSync(join(test.dataDir, "risu.db"))).toBe(true);
  });
});
