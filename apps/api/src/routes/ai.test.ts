import type { TestUser } from "../test/authHelpers";
import type { FakeAi } from "../test/fakeAi";
import { Buffer } from "node:buffer";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import sharp from "sharp";
import { z } from "zod";
import { createApp } from "../app";
import { aiUsage } from "../db/schema";
import { countedAsOne } from "../lib/ai/access";
import { usageMonth } from "../lib/ai/usage";
import { call } from "../test/apiHelpers";
import { createTestUser, jsonOf, testOrigin } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";
import { aiRecipe, aiSettings, createFakeAi } from "../test/fakeAi";
import { restoreClock, tick, waitFor } from "../test/timing";

let ai: FakeAi;
let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;
let admin: TestUser;
let user: TestUser;
let site: ReturnType<typeof Bun.serve>;

beforeEach(async () => {
  ai = createFakeAi();
  test = createTestContext({ RISU_RECIPES_IMPORT_ALLOW_PRIVATE_TARGETS: "true" }, {}, {}, {}, ai.deps);
  app = createApp(test.ctx);
  admin = await createTestUser(test.ctx, { role: "admin" });
  user = await createTestUser(test.ctx);
});

afterEach(() => {
  restoreClock();
  test.cleanup();
  void site?.stop(true);
});

async function turnOn(overrides: Parameters<typeof aiSettings>[0] = {}) {
  expect((await call(app, admin, "/admin/ai", { method: "PUT", body: aiSettings(overrides) })).status).toBe(200);
  ai.calls.length = 0;
}

function send(as: Pick<TestUser, "cookie"> | undefined, text: string, files: File[] = []) {
  const form = new FormData();
  form.set("text", text);
  files.forEach((file) => form.append("files", file));
  return app.request("/api/v1/ai/import", { method: "POST", body: form, headers: { origin: testOrigin, ...(as ? { cookie: as.cookie } : {}) } }, {});
}

const usedBy = async (as: TestUser) => (await jsonOf(await call(app, as, "/ai"))).used;
const errorOf = async (response: Response) => [response.status, (await jsonOf(response)).error];

/** A photo with metadata, as phones make them */
const photo = async (size = 3000) => new File([new Uint8Array(await sharp({ create: { width: size, height: 100, channels: 3, background: "red" } }).withExif({ IFD0: { Artist: "Somebody" } }).png().toBuffer())], "IMG_1.png", { type: "image/png" });
const pdf = () => new File(["%PDF-1.7 recipe"], "secret name.pdf", { type: "application/pdf" });

describe("GET /api/v1/ai", () => {
  it("is only for people with an account", async () => {
    expect((await call(app, undefined, "/ai")).status).toBe(401);
    expect((await send(undefined, "Soup")).status).toBe(401);
  });

  it("says who receives texts and photos, and what is left", async () => {
    expect(await jsonOf(await call(app, user, "/ai"))).toEqual({ available: false });
    await turnOn({ monthlyLimit: 5 });
    expect(await jsonOf(await call(app, user, "/ai"))).toEqual({ available: true, provider: "openai", readsImages: true, readsPdf: true, monthlyLimit: 5, used: 0 });
  });

  it("is off for everyone when turned off, and for those not selected", async () => {
    await turnOn({ access: "selected", userIds: [user.id, "gone"] });
    expect((await jsonOf(await call(app, user, "/ai"))).available).toBe(true);
    expect((await jsonOf(await call(app, admin, "/ai"))).available).toBe(false);
    expect(await errorOf(await send(admin, "Soup"))).toEqual([409, "ai_unavailable"]);
    await turnOn({ enabled: false });
    expect((await jsonOf(await call(app, user, "/ai"))).available).toBe(false);
    expect(await errorOf(await send(user, "Soup"))).toEqual([409, "ai_unavailable"]);
    expect(ai.calls).toEqual([]);
  });
});

describe("POST /api/v1/ai/import", () => {
  it("turns a text into a recipe, matches the categories and saves nothing", async () => {
    await turnOn();
    ai.willAnswer({ problem: "", recipe: aiRecipe({ categories: ["dinner"] }), estimated: ["times", "times"] });
    const response = await send(user, "Something with leek");
    expect(response.status).toBe(200);
    const body = await jsonOf(response);
    const dinner = (await jsonOf(await call(app, user, "/categories"))).find((category: { name: string }) => category.name === "Dinner");
    expect(body).toMatchObject({ recipe: { title: "Leek soup", categoryIds: [dinner.id], prepTime: 900 }, cover: null, estimated: ["times"] });
    expect((await jsonOf(await call(app, user, "/recipes"))).total).toBe(0);
    expect(JSON.stringify(ai.calls[0]!.body.input)).toContain("Something with leek");
    // Who asks is nobody's business
    expect(JSON.stringify(ai.calls[0]!.body)).not.toContain(user.email);
    expect(JSON.stringify(ai.calls[0]!.body)).not.toContain(user.id);
  });

  it("sends photos small and without their metadata, and files without their names", async () => {
    await turnOn();
    ai.willAnswer({ problem: "", recipe: aiRecipe(), estimated: [] });
    expect((await send(user, "for 4 people", [await photo(), pdf()])).status).toBe(200);
    const [image, document, text] = ai.calls[0]!.body.input[0].content;
    const picture = Buffer.from(image.image_url.split(",")[1], "base64");
    const { format, width, exif } = await sharp(picture).metadata();
    expect({ format, width, exif }).toEqual({ format: "jpeg", width: 2000, exif: undefined });
    expect(document).toMatchObject({ type: "input_file", filename: "recipe.pdf" });
    expect(text.text).toContain("for 4 people");
  });

  it("gives the reason of the AI when there is no recipe", async () => {
    await turnOn();
    ai.willAnswer({ problem: "I only see a cat.", recipe: null, estimated: [] });
    expect(await jsonOf(await send(user, "", [await photo(100)]))).toEqual({ recipe: null, reason: "I only see a cat." });
    expect(await usedBy(user)).toBe(1);
  });

  it("refuses files the model cannot read, other files and an empty request", async () => {
    ai.willAnswer({ color: "none" });
    await turnOn();
    expect(await errorOf(await send(user, "", [await photo(100)]))).toEqual([415, "unsupported_image"]);
    expect(await errorOf(await send(user, "", [pdf()]))).toEqual([415, "unsupported_image"]);
    await turnOn({ model: "gpt-7" });
    expect(await errorOf(await send(user, "", [new File(["<svg/>"], "a.svg")]))).toEqual([415, "unsupported_image"]);
    expect((await send(user, " ")).status).toBe(400);
    expect((await call(app, user, "/ai/import", { body: { text: "Soup" } })).status).toBe(400);
    expect((await send(user, "x".repeat(20_001))).status).toBe(400);
    expect((await send(user, "", Array.from({ length: 11 }, pdf))).status).toBe(400);
    expect(ai.calls).toEqual([]);
    expect(await usedBy(user)).toBe(0);
  });

  it("stops at the monthly limit, also for requests at the same time, and starts anew next month", async () => {
    await turnOn({ monthlyLimit: 2 });
    for (let index = 0; index < 2; index++) {
      ai.willAnswer({ problem: "", recipe: aiRecipe(), estimated: [] });
    }
    const statuses = (await Promise.all(["a", "b", "c"].map((text) => send(user, text)))).map(({ status }) => status);
    expect(statuses.toSorted()).toEqual([200, 200, 409]);
    expect(await errorOf(await send(user, "Soup"))).toEqual([409, "ai_limit_reached"]);
    expect(ai.calls).toHaveLength(2);
    expect((await jsonOf(await call(app, admin, "/ai"))).used).toBe(0);
    tick(32 * 24 * 60 * 60 * 1000);
    admin = await createTestUser(test.ctx, { role: "admin" });
    user = { ...user, cookie: (await createTestUser(test.ctx)).cookie };
    expect(await usedBy(user)).toBe(0);
  });

  it("does not count what the provider failed at", async () => {
    await turnOn();
    ai.willRespond(() => Response.json({ error: { code: "rate_limit_exceeded" } }, { status: 429 }));
    expect(await errorOf(await send(user, "Soup"))).toEqual([422, "ai_rate_limited"]);
    ai.willAnswer({ something: "else" });
    expect(await errorOf(await send(user, "Soup"))).toEqual([422, "ai_failed"]);
    ai.willAnswer({ problem: "", recipe: aiRecipe({ title: " " }), estimated: [] });
    expect(await errorOf(await send(user, "Soup"))).toEqual([422, "ai_failed"]);
    ai.willRespond(() => Promise.reject(new Error("socket closed")));
    expect(await errorOf(await send(user, "Soup"))).toEqual([422, "ai_unreachable"]);
    expect(await usedBy(user)).toBe(0);
    expect(test.ctx.db.select().from(aiUsage).all()).toEqual([expect.objectContaining({ requests: 0 })]);
  });

  it("counts a cancelled request only when the provider was asked", async () => {
    await turnOn();
    const ask = (signal: AbortSignal) => countedAsOne(test.ctx, user.id, signal, (question) => question({ system: "", messages: [] }, z.object({})));
    await expect(ask(AbortSignal.abort())).rejects.toMatchObject({ aiCode: "ai_unreachable" });
    expect(ai.calls).toEqual([]);
    expect(await usedBy(user)).toBe(0);
    const request = new AbortController();
    ai.willRespond(() => {
      request.abort();
      throw new Error("aborted");
    });
    await expect(ask(request.signal)).rejects.toMatchObject({ aiCode: "ai_unreachable" });
    expect(await usedBy(user)).toBe(1);
  });

  it("runs two at once per person, and the next when one is done", async () => {
    await turnOn();
    let finish = () => {};
    const held = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const busy = () => held.then(() => Response.json({}, { status: 503 }));
    ai.willRespond(busy);
    ai.willRespond(busy);
    const running = [send(user, "Soup"), send(user, "Stew")];
    await waitFor(() => ai.calls.length === 2);
    expect(await errorOf(await send(user, "Pie"))).toEqual([429, "rate_limited"]);
    ai.willAnswer({ problem: "Not food", recipe: null, estimated: [] });
    expect((await send(admin, "Pie")).status).toBe(200);
    finish();
    await Promise.all(running);
    ai.willAnswer({ problem: "Not food", recipe: null, estimated: [] });
    expect((await send(user, "Pie")).status).toBe(200);
  });

  it("changes the month in the time zone of the server settings", () => {
    const config = { ...test.ctx.config, server: { ...test.ctx.config.server, timezone: "Europe/Berlin" } };
    expect(usageMonth({ config }, new Date("2026-08-31T21:59:00Z"))).toBe("2026-08");
    expect(usageMonth({ config }, new Date("2026-08-31T22:01:00Z"))).toBe("2026-09");
  });

  describe("with a link", () => {
    const recipePage = "<title>x</title><script type=\"application/ld+json\">{\"@type\":\"Recipe\",\"name\":\"Stew\",\"recipeIngredient\":[\"1 pot\"]}</script>";
    const plainPage = "<head><meta property=\"og:image\" content=\"/pot.png\"><meta property=\"og:site_name\" content=\"Pots\"></head><script>var hidden = 1</script><h1>Stew</h1><p>Take a pot.</p>";

    const serve = () => {
      site = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch: async (request) => {
          const { pathname } = new URL(request.url);
          const pages: Record<string, string> = { "/recipe": recipePage, "/plain": plainPage };
          if (pathname === "/pot.png") {
            return new Response("png", { headers: { "content-type": "image/png" } });
          }
          return pages[pathname] ? new Response(pages[pathname], { headers: { "content-type": "text/html" } }) : new Response("No", { status: 403 });
        },
      });
      return `http://127.0.0.1:${site.port}`;
    };

    it("takes the recipe of the page without asking the AI", async () => {
      await turnOn();
      const body = await jsonOf(await send(user, `${serve()}/recipe`));
      expect(body).toMatchObject({ recipe: { title: "Stew" }, estimated: [] });
      expect(ai.calls).toEqual([]);
      expect(await usedBy(user)).toBe(0);
    });

    it("has the AI read a page without one, and keeps its source and picture", async () => {
      await turnOn();
      const url = `${serve()}/plain`;
      ai.willAnswer({ problem: "", recipe: aiRecipe(), estimated: [] });
      const body = await jsonOf(await send(user, `${url} for 2 people`));
      expect(body.recipe.sources).toEqual([{ name: "Pots", url }]);
      expect(body.cover).toEqual({ contentType: "image/png", data: Buffer.from("png").toString("base64") });
      const texts = ai.calls[0]!.body.input[0].content.map((part: { text: string }) => part.text);
      expect(texts[0]).toBe("<web_page>\nStew\nTake a pot.\n</web_page>");
      expect(texts[1]).toBe("The person writes:\nfor 2 people");
    });

    it("says when the site refuses to be read", async () => {
      await turnOn();
      expect(await errorOf(await send(user, `${serve()}/blocked`))).toEqual([422, "site_refused"]);
      expect(await errorOf(await send(user, "http://169.254.169.254/latest"))).toEqual([400, "blocked_target"]);
      expect(await usedBy(user)).toBe(0);
    });
  });
});
