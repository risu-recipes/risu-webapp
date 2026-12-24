import type { ImportJob, ImportPreview } from "@risu/shared/import";
import type { AuthUser } from "../lib/auth/types";
import type { ImportFormatModule } from "../lib/imports/fromFile/formats/importFormat";
import type { TestUser } from "../test/authHelpers";
import { Buffer } from "node:buffer";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { userTopic } from "@risu/shared/live";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createApp } from "../app";
import { cookedEvents, images, recipes } from "../db/schema";
import { emptyBundle } from "../lib/imports/fromFile/bundle";
import { importFormatModules } from "../lib/imports/fromFile/formats/formats";
import { runImport, uploadImport as uploadWith } from "../lib/imports/fromFile/imports";
import { addRecipe } from "../lib/imports/fromFile/recipeDraft";
import { call, createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { pretendFreeSpace } from "../test/diskSpace";
import { photoWithGps, uploadPicture } from "../test/images";
import { listen } from "../test/liveHelpers";
import { uploadImport, zipOf } from "../test/zips";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  test = createTestContext();
  app = createApp(test.ctx);
});

afterEach(() => {
  test.cleanup();
});

async function users() {
  const admin = await createTestUser(test.ctx, { role: "admin" });
  return { admin, alice: await createTestUser(test.ctx), bob: await createTestUser(test.ctx) };
}

async function authUser(user: TestUser): Promise<AuthUser> {
  return (await test.ctx.auth.api.getSession({ headers: new Headers({ cookie: user.cookie }) }))!.user as AuthUser;
}

async function exportZip(user: TestUser): Promise<Uint8Array> {
  const response = await call(app, user, "/me/export");
  expect(response.status).toBe(200);
  return new Uint8Array(await response.arrayBuffer());
}

async function preview(user: TestUser, name: string, bytes: Uint8Array | string): Promise<ImportPreview> {
  const response = await uploadImport(app, user, name, bytes);
  expect(response.status).toBe(201);
  return jsonOf(response);
}

async function run(user: TestUser, id: string, body: Record<string, unknown> = {}): Promise<ImportJob> {
  const response = await call(app, user, `/me/imports/${id}/run`, { body });
  expect(response.status).toBe(202);
  await test.ctx.imports.get(id)!.finished;
  return jsonOf(await call(app, user, `/me/imports/${id}`));
}

type ListedRecipe = { id: string; title: string; visibility: string; hasCover: boolean; stepPictureIds: string[]; categoryIds: string[]; rating: number | null };
const recipesOf = async (user: TestUser) => ((await jsonOf(await call(app, user, "/recipes?limit=100"))).items as ListedRecipe[]);
const risuRecipe = (title: string, extra: Record<string, unknown> = {}) => ({ title, ingredientCategories: [{ ingredients: [{ name: "Flour", amount: 200, unit: "g" }] }], stepCategories: [{ steps: [{ text: "Mix" }] }], ...extra });
const allChoices = { collections: true, history: true, planning: false, duplicates: "skip" } as const;

/** Writes a different name over one in a zip of the same length, as a hand-made zip could have it */
function renameEntry(zip: Uint8Array, from: string, to: string): Uint8Array {
  const bytes = Buffer.from(zip);
  const search = Buffer.from(from);
  for (let at = bytes.indexOf(search); at !== -1; at = bytes.indexOf(search, at + 1)) {
    Buffer.from(to).copy(bytes, at);
  }
  return new Uint8Array(bytes);
}

/** Makes every entry of a zip claim `size` unpacked bytes, as a zip bomb does */
function claimSize(zip: Uint8Array, size: number): Uint8Array {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  for (let at = 0; at + 4 <= zip.byteLength; at++) {
    const signature = view.getUint32(at, true);
    if (signature === 0x04034B50) {
      view.setUint32(at + 22, size, true);
    } else if (signature === 0x02014B50) {
      view.setUint32(at + 24, size, true);
    }
  }
  return zip;
}

describe("GET /me/imports", () => {
  it("tells the size limit and the formats it reads, to users only", async () => {
    const { alice } = await users();
    expect((await call(app, undefined, "/me/imports")).status).toBe(401);
    expect(await jsonOf(await call(app, alice, "/me/imports"))).toEqual({ maxSizeMb: 500, formats: importFormatModules.map((module) => module.id) });
  });
});

describe("POST /me/imports", () => {
  it("previews a file without saving anything", async () => {
    const { alice } = await users();
    await createRecipe(app, alice, { title: "Pancakes" });
    const found = await preview(alice, "recipes.json", JSON.stringify([risuRecipe("Pancakes"), risuRecipe("Waffles", { rating: 4 })]));
    expect(found).toMatchObject({
      fileName: "recipes.json",
      format: "risu-recipes",
      counts: { recipes: 2, pictures: 0, collections: 0, cooked: 0, ratings: 1, planEntries: 0, shoppingItems: 0 },
      duplicates: ["Pancakes"],
      duplicateCount: 1,
      offers: { collections: false, history: true, planning: false },
      warnings: [],
    });
    expect((await recipesOf(alice)).map((recipe) => recipe.title)).toEqual(["Pancakes"]);
    expect(existsSync(join(test.ctx.imports.root, found.id, "upload"))).toBe(true);
  });

  it("answers 401 to visitors and 403 to banned users", async () => {
    await users();
    const banned = await createTestUser(test.ctx, { banned: true });
    expect((await uploadImport(app, undefined, "a.json", "[]")).status).toBe(401);
    expect((await uploadImport(app, banned, "a.json", "[]")).status).toBe(403);
  });

  it("refuses a file of no known format with 415 and keeps nothing of it", async () => {
    const { alice } = await users();
    const response = await uploadImport(app, alice, "notes.txt", "Just some notes");
    expect(response.status).toBe(415);
    expect(await jsonOf(response)).toMatchObject({ error: "unsupported_import" });
    expect(readdirSync(test.ctx.imports.root)).toEqual([]);
  });

  it("refuses an empty body", async () => {
    const { alice } = await users();
    expect((await uploadImport(app, alice, "a.json", new Uint8Array())).status).toBe(400);
  });

  it("refuses a file while the disk is nearly full, and leaves nothing behind", async () => {
    const { alice } = await users();
    const space = pretendFreeSpace(100);
    try {
      const response = await uploadImport(app, alice, "a.json", JSON.stringify([risuRecipe("Soup")]));
      expect(response.status).toBe(507);
      expect(await jsonOf(response)).toMatchObject({ error: "storage_full" });
    } finally {
      space.mockRestore();
    }
    expect(readdirSync(test.ctx.imports.root)).toEqual([]);
  });

  it("refuses a file over the configured limit with 413 and the limit in the message", async () => {
    test.cleanup();
    test = createTestContext({ RISU_STORAGE_MAX_IMPORT_MB: "1" });
    app = createApp(test.ctx);
    const { alice } = await users();
    const response = await uploadImport(app, alice, "big.json", new Uint8Array(1024 * 1024 + 10).fill(32));
    expect(response.status).toBe(413);
    expect(await jsonOf(response)).toMatchObject({ error: "import_too_large", message: "The file is larger than 1 MB" });
    expect(readdirSync(test.ctx.imports.root)).toEqual([]);
    expect(await jsonOf(await call(app, alice, "/me/imports"))).toMatchObject({ maxSizeMb: 1 });
  });

  it("takes an upload larger than other requests may be, but only on its own route", async () => {
    test.cleanup();
    test = createTestContext({ RISU_STORAGE_MAX_UPLOAD_MB: "1" });
    app = createApp(test.ctx);
    const { alice } = await users();
    const padding = " ".repeat(3 * 1024 * 1024);
    expect((await uploadImport(app, alice, "padded.json", `${JSON.stringify([risuRecipe("Big")])}${padding}`)).status).toBe(201);
    const other = await uploadPicture(app, alice, "/me/avatar", Buffer.from(padding));
    expect(other.status).toBe(413);
  });

  it("refuses a zip bomb before unpacking it", async () => {
    const { alice } = await users();
    const zip = claimSize(await zipOf({ "export.json": "{}", "pictures/a.webp": "x" }), 0xFFFF_FFF0);
    const response = await uploadImport(app, alice, "bomb.zip", zip);
    expect(response.status).toBe(422);
    expect(await jsonOf(response)).toMatchObject({ error: "import_unreadable" });
    expect(readdirSync(test.ctx.imports.root)).toEqual([]);
  });

  it("refuses a zip with a name that leaves its folder", async () => {
    const { alice } = await users();
    const zip = renameEntry(await zipOf({ "export.json": "{}", "aa/passwd": "x" }), "aa/passwd", "../passwd");
    const response = await uploadImport(app, alice, "evil.zip", zip);
    expect(response.status).toBe(422);
    expect(await jsonOf(response)).toMatchObject({ error: "import_unreadable" });
  });

  it("refuses a damaged zip", async () => {
    const { alice } = await users();
    const zip = await zipOf({ "export.json": "{}" });
    expect((await uploadImport(app, alice, "cut.zip", zip.slice(0, zip.byteLength - 30))).status).toBe(422);
  });

  it("is rate limited per user", async () => {
    test.cleanup();
    test = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    app = createApp(test.ctx);
    const { alice } = await users();
    const statuses: number[] = [];
    for (let index = 0; index <= 10; index++) {
      statuses.push((await uploadImport(app, alice, "a.json", JSON.stringify(risuRecipe("A")))).status);
    }
    expect(statuses.at(-1)).toBe(429);
  });

  it("replaces a preview the user did not run with the next upload", async () => {
    const { alice } = await users();
    const first = await preview(alice, "a.json", JSON.stringify(risuRecipe("A")));
    const second = await preview(alice, "b.json", JSON.stringify(risuRecipe("B")));
    expect((await call(app, alice, `/me/imports/${first.id}`)).status).toBe(404);
    expect((await call(app, alice, `/me/imports/${second.id}`)).status).toBe(200);
    expect(readdirSync(test.ctx.imports.root)).toEqual([second.id]);
  });
});

describe("GET /me/imports/:id and POST /me/imports/:id/run", () => {
  it("are only for the user who uploaded the file", async () => {
    const { alice, bob } = await users();
    const found = await preview(alice, "a.json", JSON.stringify(risuRecipe("A")));
    expect((await call(app, bob, `/me/imports/${found.id}`)).status).toBe(404);
    expect((await call(app, bob, `/me/imports/${found.id}/run`, { body: {} })).status).toBe(404);
    expect((await call(app, undefined, `/me/imports/${found.id}`)).status).toBe(401);
    expect(await jsonOf(await call(app, alice, `/me/imports/${found.id}`))).toMatchObject({ id: found.id, state: "ready", progress: null, summary: null });
  });

  it("imports the recipes as private ones, and refuses to run twice", async () => {
    const { alice } = await users();
    const found = await preview(alice, "recipes.json", JSON.stringify([risuRecipe("Pancakes", { visibility: "public", rating: 5 }), risuRecipe("Waffles")]));
    const job = await run(alice, found.id);
    expect(job).toMatchObject({ state: "done", progress: { recipes: { done: 2, total: 2 } } });
    expect(job.summary!.imported).toMatchObject({ recipes: 2, ratings: 1 });
    const mine = await recipesOf(alice);
    expect(mine.map((recipe) => [recipe.title, recipe.visibility]).sort()).toEqual([["Pancakes", "private"], ["Waffles", "private"]]);
    expect(mine.find((recipe) => recipe.title === "Pancakes")!.rating).toBe(5);
    expect((await call(app, alice, `/me/imports/${found.id}/run`, { body: {} })).status).toBe(409);
    expect(readdirSync(test.ctx.imports.root)).toEqual([]);
  });

  it("tells the open devices once, not for every recipe", async () => {
    const { alice } = await users();
    const found = await preview(alice, "recipes.json", JSON.stringify([risuRecipe("Pancakes"), risuRecipe("Waffles"), risuRecipe("Crepes")]));
    const events = listen(test.ctx, [userTopic(alice.id)]);
    await run(alice, found.id);
    expect(events.filter((event) => event.type === "changed" && event.payload.resource === "recipe").map((event) => event.payload)).toEqual([{ resource: "recipe" }]);
  });

  it("refuses unknown choices", async () => {
    const { alice } = await users();
    const found = await preview(alice, "a.json", JSON.stringify(risuRecipe("A")));
    expect((await call(app, alice, `/me/imports/${found.id}/run`, { body: { duplicates: "merge" } })).status).toBe(400);
    expect((await call(app, alice, `/me/imports/${found.id}/run`, { body: { everything: true } })).status).toBe(400);
  });

  it("skips recipes the user already has by default, and imports them as copies when asked", async () => {
    const { alice } = await users();
    await createRecipe(app, alice, { title: "Pancakes" });
    const file = JSON.stringify([risuRecipe("pancakes "), risuRecipe("Waffles")]);
    const skipped = await run(alice, (await preview(alice, "a.json", file)).id);
    expect(skipped.summary!.imported.recipes).toBe(1);
    expect(skipped.summary!.skipped.duplicates).toEqual(["pancakes"]);
    expect((await recipesOf(alice)).map((recipe) => recipe.title).sort()).toEqual(["Pancakes", "Waffles"]);

    const copied = await run(alice, (await preview(alice, "a.json", file)).id, { duplicates: "copy" });
    expect(copied.summary!.imported.recipes).toBe(2);
    expect(copied.summary!.skipped.duplicates).toEqual([]);
    expect((await recipesOf(alice)).map((recipe) => recipe.title).sort()).toEqual(["Pancakes", "Waffles", "Waffles", "pancakes"]);
  });

  it("leaves out ratings when history is switched off", async () => {
    const { alice } = await users();
    const job = await run(alice, (await preview(alice, "a.json", JSON.stringify(risuRecipe("A", { rating: 4 })))).id, { history: false });
    expect(job.summary!.imported.ratings).toBe(0);
    expect((await recipesOf(alice))[0].rating).toBeNull();
  });

  it("maps categories by name, creates missing ones only for admins and counts the rest", async () => {
    const { admin, alice } = await users();
    const categories = (await jsonOf(await call(app, alice, "/categories"))) as { id: string; name: string }[];
    const file = JSON.stringify([risuRecipe("A", { categories: [categories[0].name.toUpperCase(), "Space food"] })]);
    const byUser = await run(alice, (await preview(alice, "a.json", file)).id);
    expect(byUser.summary!).toMatchObject({ imported: { newCategories: 0 }, skipped: { categories: 1 } });
    expect((await recipesOf(alice))[0].categoryIds).toEqual([categories[0].id]);

    const byAdmin = await run(admin, (await preview(admin, "a.json", file)).id);
    expect(byAdmin.summary!).toMatchObject({ imported: { newCategories: 1 }, skipped: { categories: 0 } });
    const created = ((await jsonOf(await call(app, admin, "/categories"))) as { id: string; name: string }[]).find((category) => category.name === "Space food")!;
    expect((await recipesOf(admin))[0].categoryIds.sort()).toEqual([categories[0].id, created.id].sort());
  });

  it("lets a user run only one import at a time", async () => {
    const { alice } = await users();
    const user = await authUser(alice);
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    const reads = new Map<string, number>();
    const slow: ImportFormatModule = {
      id: "slow",
      detect: async (file) => file.name.endsWith(".slow"),
      read: async (file) => {
        const count = (reads.get(file.name) ?? 0) + 1;
        reads.set(file.name, count);
        // The run of the first file (its second read, after the preview) waits; keyed on the name, as the run opens
        // its file before reading and the next upload may read first
        if (file.name === "a.slow" && count === 2) {
          await gate;
        }
        const bundle = emptyBundle();
        addRecipe(bundle, risuRecipe(`Slow ${file.name} ${count}`), {});
        return bundle;
      },
    };
    const modules = [slow, ...importFormatModules];
    const upload = (name: string) => uploadWith(test.ctx, user, new Request("http://x/", { method: "POST", body: "x" }), name, modules);
    const first = await upload("a.slow");
    expect(runImport(test.ctx, user, first.id, allChoices, modules).state).toBe("running");
    const second = await upload("b.slow");
    expect(() => runImport(test.ctx, user, second.id, allChoices, modules)).toThrow("Another import is still running");
    open();
    await test.ctx.imports.get(first.id)!.finished;
    expect(test.ctx.imports.get(first.id)!.state).toBe("done");
  });
});

describe("one user, several uploads", () => {
  it("takes one upload at a time, so parallel ones do not pile up on the disk", async () => {
    const { alice, bob } = await users();
    const file = JSON.stringify([risuRecipe("Soup")]);
    // The first upload stays open until the others are answered
    let finish = () => {};
    const started = Promise.withResolvers<void>();
    const slowFile = new ReadableStream({
      pull(controller) {
        started.resolve();
        return new Promise<void>((resolve) => {
          finish = () => {
            controller.enqueue(new TextEncoder().encode(file));
            controller.close();
            resolve();
          };
        });
      },
    }, { highWaterMark: 0 });
    const first = uploadImport(app, alice, "a.json", slowFile);
    await started.promise;
    const second = await uploadImport(app, alice, "a.json", file);
    expect(second.status).toBe(409);
    expect(await jsonOf(second)).toMatchObject({ error: "import_busy" });
    expect((await uploadImport(app, bob, "a.json", file)).status).toBe(201);
    finish();
    expect((await first).status).toBe(201);
    expect(readdirSync(test.ctx.imports.root)).toHaveLength(2);
    // The next one replaces the preview
    expect((await uploadImport(app, alice, "b.json", file)).status).toBe(201);
    expect(readdirSync(test.ctx.imports.root)).toHaveLength(2);
  });

  it("takes the next upload after one that was refused", async () => {
    const { alice } = await users();
    expect((await uploadImport(app, alice, "a.txt", "nothing")).status).toBe(415);
    expect((await uploadImport(app, alice, "a.json", JSON.stringify([risuRecipe("Soup")]))).status).toBe(201);
  });
});

describe("stopping the server during an import", () => {
  it("finishes the recipe it is writing with its picture, stops there and says so in the log", async () => {
    const { alice } = await users();
    const user = await authUser(alice);
    let stopped: Promise<void> | undefined;
    const photo = await photoWithGps();
    const pictures: ImportFormatModule = {
      id: "pictures",
      detect: async () => true,
      read: async () => {
        const bundle = emptyBundle();
        const cover = async () => {
          stopped ??= test.ctx.imports.stop();
          return photo;
        };
        ["One", "Two", "Three"].forEach((title) => addRecipe(bundle, risuRecipe(title), { cover }));
        return bundle;
      },
    };
    const preview = await uploadWith(test.ctx, user, new Request("http://x/", { method: "POST", body: "x" }), "a", [pictures]);
    runImport(test.ctx, user, preview.id, allChoices, [pictures]);
    await test.ctx.imports.get(preview.id)!.finished;
    await stopped;
    const saved = await recipesOf(alice);
    expect(saved.map((recipe) => recipe.title)).toEqual(["One"]);
    expect(test.ctx.db.select().from(images).all().map((image) => image.kind).sort()).toEqual(["cover", "cover-thumb"]);
    expect(test.logs.find((entry) => entry.message === "Import interrupted by a restart")?.fields).toMatchObject({ recipes: 1, of: 3 });
  });

  it("does not wait longer than the given time", async () => {
    const { alice } = await users();
    const user = await authUser(alice);
    const endless: ImportFormatModule = {
      id: "endless",
      detect: async () => true,
      read: (file) => (file.name === "read" ? Promise.resolve(emptyBundle()) : new Promise(() => {})),
    };
    const preview = await uploadWith(test.ctx, user, new Request("http://x/", { method: "POST", body: "x" }), "read", [endless]);
    test.ctx.imports.get(preview.id)!.preview.fileName = "hangs";
    runImport(test.ctx, user, preview.id, allChoices, [endless]);
    await test.ctx.imports.stop(20);
    expect(test.ctx.imports.get(preview.id)!.state).toBe("running");
  });
});

describe("a disk that fills up during an import", () => {
  it("ends the import instead of using up the space of the database, and tells the devices what was saved", async () => {
    const { alice } = await users();
    const user = await authUser(alice);
    const photo = await photoWithGps();
    let free = 5000;
    const space = pretendFreeSpace(() => free);
    const pictures: ImportFormatModule = {
      id: "pictures",
      detect: async () => true,
      read: async () => {
        const bundle = emptyBundle();
        addRecipe(bundle, risuRecipe("One"), { cover: async () => photo });
        addRecipe(bundle, risuRecipe("Two"), {
          cover: async () => {
            free = 0;
            return photo;
          },
        });
        addRecipe(bundle, risuRecipe("Three"));
        return bundle;
      },
    };
    const preview = await uploadWith(test.ctx, user, new Request("http://x/", { method: "POST", body: "x" }), "a", [pictures]);
    const events = listen(test.ctx, [userTopic(user.id)]);
    runImport(test.ctx, user, preview.id, allChoices, [pictures]);
    await test.ctx.imports.get(preview.id)!.finished;
    space.mockRestore();
    expect(test.ctx.imports.get(preview.id)!.state).toBe("failed");
    expect((await recipesOf(alice)).map((recipe) => recipe.title).sort()).toEqual(["One", "Two"]);
    expect(test.ctx.db.select().from(images).all()).toHaveLength(2);
    expect(events.map((event) => event.payload)).toContainEqual({ resource: "recipe" });
  });
});

describe("adding a format", () => {
  it("takes one module in the list: preview, duplicates, writing and summary come for free", async () => {
    const { alice } = await users();
    await createRecipe(app, alice, { title: "Known" });
    const user = await authUser(alice);
    // A made-up format: one recipe title per line, in a file that starts with "RECIPES"
    const lines: ImportFormatModule = {
      id: "lines",
      detect: async (file) => !file.zip && (await file.text()).startsWith("RECIPES\n"),
      read: async (file) => {
        const bundle = emptyBundle();
        for (const title of (await file.text()).split("\n").slice(1).filter(Boolean)) {
          addRecipe(bundle, { title, stepCategories: [{ steps: [{ text: "Cook" }] }] }, {});
        }
        return bundle;
      },
    };
    const modules = [...importFormatModules, lines];
    const found = await uploadWith(test.ctx, user, new Request("http://x/", { method: "POST", body: "RECIPES\nKnown\nNew one\n" }), "list.txt", modules);
    expect(found).toMatchObject({ format: "lines", counts: { recipes: 2 }, duplicates: ["Known"] });
    runImport(test.ctx, user, found.id, allChoices, modules);
    await test.ctx.imports.get(found.id)!.finished;
    expect(test.ctx.imports.get(found.id)!.summary).toMatchObject({ imported: { recipes: 1 }, skipped: { duplicates: ["Known"] } });
    expect((await recipesOf(alice)).map((recipe) => recipe.title).sort()).toEqual(["Known", "New one"]);
  });
});

describe("round trip", () => {
  it("imports the export of one user into another: recipes, pictures, collections with their cover, history and planning", async () => {
    const { alice, bob } = await users();
    const categories = (await jsonOf(await call(app, alice, "/categories"))) as { id: string }[];
    const pancakes = await createRecipe(app, alice, { title: "Pancakes", visibility: "public", rating: 4, categoryIds: [categories[0].id], stepCategories: [{ steps: [{ id: "s1", text: "Fry" }] }] });
    const soup = await createRecipe(app, alice, { title: "Soup" });
    const bobs = await createRecipe(app, bob, { title: "Bob's stew", visibility: "public" });
    expect((await uploadPicture(app, alice, `/recipes/${pancakes.id}/cover`, await photoWithGps())).status).toBe(200);
    expect((await call(app, alice, `/recipes/${pancakes.id}/cover/position`, { method: "PUT", body: { x: 50, y: 85 } })).status).toBe(200);
    expect((await uploadPicture(app, alice, `/recipes/${pancakes.id}/steps/s1/picture`, await photoWithGps())).status).toBe(200);
    const collection = (await jsonOf(await call(app, alice, "/collections", { body: { name: "Breakfast", visibility: "public" } }))) as { id: string };
    expect((await call(app, alice, `/collections/${collection.id}/recipes/${pancakes.id}`, { method: "PUT" })).status).toBeLessThan(300);
    expect((await call(app, alice, `/collections/${collection.id}/recipes/${bobs.id}`, { method: "PUT" })).status).toBeLessThan(300);
    expect((await uploadPicture(app, alice, `/collections/${collection.id}/cover`, await photoWithGps())).status).toBe(200);
    expect((await call(app, alice, `/collections/${collection.id}/cover/position`, { method: "PUT", body: { x: 5, y: 15 } })).status).toBe(200);
    expect((await call(app, alice, `/recipes/${pancakes.id}/cooked`, { body: {} })).status).toBeLessThan(300);
    expect((await call(app, alice, `/recipes/${bobs.id}/save`, { method: "PUT" })).status).toBeLessThan(300);
    expect((await call(app, alice, "/shopping-list/items", { body: { name: "Milk", amount: 2, unit: "l" } })).status).toBeLessThan(300);
    expect((await call(app, alice, "/shopping-list/recipes", { body: { recipeId: soup.id } })).status).toBeLessThan(300);

    const zip = await exportZip(alice);
    const found = await preview(bob, "risu-export.zip", zip);
    expect(found).toMatchObject({
      format: "risu-export",
      counts: { recipes: 2, pictures: 3, collections: 1, cooked: 1, ratings: 1 },
      duplicates: [],
      offers: { collections: true, history: true, planning: true },
    });
    const job = await run(bob, found.id, { planning: true });
    expect(job.state).toBe("done");
    expect(job.summary).toMatchObject({
      imported: { recipes: 2, pictures: 3, collections: 1, cooked: 1, ratings: 1 },
      skipped: { savedRecipes: 1, otherEntries: 1, recipes: 0, pictures: 0 },
    });
    expect(job.summary!.imported.shoppingItems).toBeGreaterThan(0);

    const mine = await recipesOf(bob);
    const copy = mine.find((recipe) => recipe.title === "Pancakes")!;
    expect(copy).toMatchObject({ visibility: "private", hasCover: true, coverPosition: { x: 50, y: 85 }, stepPictureIds: ["s1"], rating: 4, categoryIds: [categories[0].id] });
    expect(copy.id).not.toBe(pancakes.id);
    expect((await app.request(`/api/v1/images/recipes/${copy.id}/cover`, { headers: { cookie: bob.cookie } })).status).toBe(200);
    expect(test.ctx.db.select().from(cookedEvents).where(eq(cookedEvents.userId, bob.id)).all()).toMatchObject([{ recipeId: copy.id }]);
    const collections = JSON.stringify(await jsonOf(await call(app, bob, "/collections")));
    expect(collections).toContain("Breakfast");
    expect(collections).not.toContain("\"public\"");
    const [imported] = (await jsonOf(await call(app, bob, "/collections"))).items as { id: string; hasCover: boolean }[];
    expect(imported).toMatchObject({ hasCover: true, coverPosition: { x: 5, y: 15 } });
    expect((await app.request(`/api/v1/images/collections/${imported!.id}/cover`, { headers: { cookie: bob.cookie } })).status).toBe(200);
    const list = (await jsonOf(await call(app, bob, "/shopping-list"))) as { manual: { name: string }[]; recipes: { recipeTitle: string; recipeId: string | null }[] };
    expect(list.manual).toMatchObject([{ name: "Milk" }]);
    expect(list.recipes).toMatchObject([{ recipeTitle: "Soup", recipeId: mine.find((recipe) => recipe.title === "Soup")!.id }]);
    // Alice's recipes are untouched and still hers
    expect(test.ctx.db.select().from(recipes).where(eq(recipes.ownerId, alice.id)).all()).toHaveLength(2);
  });

  it("adds the recipes of a collection to the one of that name the user has instead of making it twice", async () => {
    const { alice, bob } = await users();
    const pancakes = await createRecipe(app, alice, { title: "Pancakes" });
    const waffles = await createRecipe(app, alice, { title: "Waffles" });
    const collection = (await jsonOf(await call(app, alice, "/collections", { body: { name: "Breakfast", visibility: "private" } }))) as { id: string };
    for (const recipe of [pancakes, waffles]) {
      expect((await call(app, alice, `/collections/${collection.id}/recipes/${recipe.id}`, { method: "PUT" })).status).toBeLessThan(300);
    }
    const zip = await exportZip(alice);
    type Listed = { id: string; name: string; recipeCount: number };
    const bobsCollections = async () => ((await jsonOf(await call(app, bob, "/collections"))).items as Listed[]);

    const first = await run(bob, (await preview(bob, "export.zip", zip)).id);
    expect(first.summary!.imported).toMatchObject({ recipes: 2, collections: 1 });
    const again = await run(bob, (await preview(bob, "export.zip", zip)).id);
    expect(again.summary!.imported).toMatchObject({ recipes: 0, collections: 0 });
    expect((await bobsCollections()).map((entry) => [entry.name, entry.recipeCount])).toEqual([["Breakfast", 2]]);

    // Copies made by a later import go into the same collection, after what it holds
    const copies = await run(bob, (await preview(bob, "export.zip", zip)).id, { duplicates: "copy" });
    expect(copies.summary!.imported).toMatchObject({ recipes: 2, collections: 0 });
    const [breakfast] = await bobsCollections();
    expect(breakfast.recipeCount).toBe(4);
    const entries = ((await jsonOf(await call(app, bob, `/collections/${breakfast.id}`))) as { recipes: { title: string }[] }).recipes;
    expect(entries.map((entry) => entry.title)).toEqual(["Pancakes", "Waffles", "Pancakes", "Waffles"]);
  });

  it("replaces the personal meal plan and shopping list only when asked", async () => {
    const { bob } = await users();
    expect((await call(app, bob, "/shopping-list/items", { body: { name: "Old item" } })).status).toBeLessThan(300);
    const recipe = { id: "r1", title: "Risotto", language: "en", ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Rice", amount: 1, unit: "cup" }] }], stepCategories: [{ name: "", steps: [{ id: "s1", text: "Cook" }] }], categoryIds: [], coverFile: null, stepPictureFiles: {} };
    const data = {
      formatVersion: 2,
      exportedAt: "2026-12-01T08:00:00.000Z",
      recipes: [recipe],
      shoppingList: { recipes: [{ recipeId: "r1", recipeTitle: "Risotto", amountMultiplier: 1, amountsTo: { amount: 2, unit: "plates" }, partial: true, items: [{ ingredientId: "i1", name: "Rice", amount: 1, unit: "cup", scales: true, checked: false }] }], manual: [{ ingredientId: null, name: "Wine", amount: null, unit: "", scales: false, checked: false }] },
      mealPlan: {
        fillDays: 3,
        showPastDays: true,
        slots: [{ id: "sl1", name: "Supper", key: null, position: 0 }],
        rules: [],
        entries: [
          { date: "2026-12-02", slotId: "sl1", title: "Risotto", recipeId: "r1", servings: 2, note: "", source: { type: "manual", ruleName: null } },
          { date: "2026-12-03", slotId: "sl1", title: "Someone's stew", recipeId: "other", servings: 4, note: "At Carla's", source: { type: "manual", ruleName: null } },
        ],
      },
    };
    const zip = await zipOf({ "export.json": data });

    const kept = await run(bob, (await preview(bob, "export.zip", zip)).id);
    expect(kept.summary!.imported).toMatchObject({ recipes: 1, planEntries: 0, shoppingItems: 0 });
    expect(((await jsonOf(await call(app, bob, "/shopping-list"))) as { manual: { name: string }[] }).manual.map((item) => item.name)).toEqual(["Old item"]);

    const found = await preview(bob, "export.zip", zip);
    expect(found).toMatchObject({ counts: { planEntries: 2, shoppingItems: 2 }, offers: { planning: true }, duplicates: ["Risotto"] });
    const replaced = await run(bob, found.id, { planning: true });
    expect(replaced.summary!.imported).toMatchObject({ recipes: 0, planEntries: 2, shoppingItems: 2 });
    const mine = await recipesOf(bob);
    const list = (await jsonOf(await call(app, bob, "/shopping-list"))) as { manual: { name: string }[]; recipes: { recipeId: string | null; partial: boolean }[] };
    expect(list.manual.map((item) => item.name)).toEqual(["Wine"]);
    // The group held only some of its lines, and still does
    expect(list.recipes).toMatchObject([{ recipeId: mine[0].id, partial: true }]);
    const plan = (await jsonOf(await call(app, bob, "/meal-plan?from=2026-12-01&to=2026-12-31"))) as { plan: { fillDays: number; showPastDays: boolean; slots: { id: string; name: string }[] }; entries: { title: string; recipeId: string | null; note: string }[] };
    expect(plan.plan).toMatchObject({ fillDays: 3, showPastDays: true, slots: [{ name: "Supper" }] });
    expect(plan.entries.map((entry) => [entry.title, entry.recipeId, entry.note])).toEqual([["Risotto", mine[0].id, ""], ["Someone's stew", null, "At Carla's"]]);
  });

  it("cleans up uploads that were never run, and leftovers from before a restart", async () => {
    const { alice } = await users();
    const found = await preview(alice, "a.json", JSON.stringify(risuRecipe("A")));
    test.ctx.imports.sweep(Date.now() + 2 * 60 * 60 * 1000);
    expect((await call(app, alice, `/me/imports/${found.id}`)).status).toBe(404);
    expect(readdirSync(test.ctx.imports.root)).toEqual([]);
    mkdirSync(join(test.ctx.imports.root, "stale"), { recursive: true });
    writeFileSync(join(test.ctx.imports.root, "stale", "upload"), "x");
    test.ctx.imports.clearLeftovers();
    expect(existsSync(join(test.ctx.imports.root, "stale"))).toBe(false);
  });
});
