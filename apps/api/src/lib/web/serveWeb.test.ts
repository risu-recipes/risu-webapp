import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../../app";
import { createTestContext } from "../../test/createTestContext";

const themeScript = "document.documentElement.className = 'dark';";
const html = `<!doctype html><title>app</title><script>${themeScript}</script><script type="module" src="/assets/app-AbCd1234.js"></script>`;
let webDir: string;
let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  webDir = mkdtempSync(join(tmpdir(), "risu-webdir-"));
  mkdirSync(join(webDir, "assets"));
  writeFileSync(join(webDir, "index.html"), html);
  writeFileSync(join(webDir, "favicon.svg"), "<svg></svg>");
  writeFileSync(join(webDir, "assets", "app-AbCd1234.js"), "console.log(1)");
  writeFileSync(join(webDir, "assets", "app-AbCd1234.js.br"), "brotli");
  test = createTestContext({ RISU_SERVER_WEB_DIR: webDir });
});

afterEach(() => {
  test.cleanup();
  rmSync(webDir, { recursive: true, force: true });
});

const browser = { Accept: "text/html,application/xhtml+xml" };

describe("serving the web app", () => {
  it("serves index.html at / without caching", async () => {
    const response = await createApp(test.ctx).request("/", { headers: browser });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(html);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(response.headers.get("Cache-Control")).toBe("no-cache");
  });

  it("serves hashed assets as immutable with the right type", async () => {
    const response = await createApp(test.ctx).request("/assets/app-AbCd1234.js");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("console.log(1)");
    expect(response.headers.get("Content-Type")).toContain("javascript");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
  });

  it("serves the precompressed copy when the client accepts it", async () => {
    const response = await createApp(test.ctx).request("/assets/app-AbCd1234.js", { headers: { "Accept-Encoding": "gzip, br" } });
    expect(response.headers.get("Content-Encoding")).toBe("br");
    expect(response.headers.get("Content-Type")).toContain("javascript");
    expect(response.headers.get("Vary")).toBe("Accept-Encoding");
    expect(await response.text()).toBe("brotli");
  });

  it("gives other files a short cache time", async () => {
    const response = await createApp(test.ctx).request("/favicon.svg");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600");
  });

  it("sends security headers with the app shell and with files", async () => {
    // The consent page for AI apps above all must not be framed (clickjacking the "Allow access" button)
    for (const path of ["/", "/recipe/12", "/connect?request=abc", "/assets/app-AbCd1234.js"]) {
      const response = await createApp(test.ctx).request(path, { headers: browser });
      expect(response.status).toBe(200);
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("X-Frame-Options")).toBe("DENY");
      expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
      expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    }
  });

  it("sends a full Content-Security-Policy with the hash of the inline script", async () => {
    const hash = createHash("sha256").update(themeScript).digest("base64");
    const response = await createApp(test.ctx).request("/", { headers: browser });
    const policy = response.headers.get("Content-Security-Policy")!;
    const directives = Object.fromEntries(policy.split("; ").map((part) => [part.split(" ")[0], part.split(" ").slice(1)]));
    expect(directives["default-src"]).toEqual(["'self'"]);
    expect(directives["script-src"]).toEqual(["'self'", `'sha256-${hash}'`]);
    expect(policy).not.toContain("unsafe-eval");
    expect(directives["script-src"]).not.toContain("'unsafe-inline'");
    expect(directives["connect-src"]).toEqual(["'self'"]);
    expect(directives["img-src"]).toEqual(["'self'", "data:", "blob:", "https://www.themealdb.com"]);
    expect(directives["object-src"]).toEqual(["'none'"]);
    expect(directives["frame-ancestors"]).toEqual(["'none'"]);
  });

  it("sends HSTS when the public URL is https, and never on plain http", async () => {
    const secure = await createApp(test.ctx).request("/", { headers: browser });
    expect(secure.headers.get("Strict-Transport-Security")).toBe("max-age=31536000");
    const api = await createApp(test.ctx).request("/api/v1/health");
    expect(api.headers.get("Strict-Transport-Security")).toBe("max-age=31536000");

    const plain = createTestContext({ RISU_SERVER_WEB_DIR: webDir, RISU_SERVER_PUBLIC_URL: "http://192.168.1.5:3000" });
    try {
      const app = createApp(plain.ctx);
      expect((await app.request("http://192.168.1.5:3000/", { headers: browser })).headers.get("Strict-Transport-Security")).toBeNull();
      expect((await app.request("http://192.168.1.5:3000/api/v1/health")).headers.get("Strict-Transport-Security")).toBeNull();
      // A request that itself came in over https counts, whatever the public URL says
      expect((await app.request("https://192.168.1.5:3000/api/v1/health")).headers.get("Strict-Transport-Security")).toBe("max-age=31536000");
    } finally {
      plain.cleanup();
    }
  });

  it("keeps share link pages out of search engines, and only those", async () => {
    const shared = await createApp(test.ctx).request("/s/some-token", { headers: browser });
    expect(shared.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const recipe = await createApp(test.ctx).request("/recipe/12", { headers: browser });
    expect(recipe.headers.get("X-Robots-Tag")).toBeNull();
  });

  it("answers HEAD", async () => {
    const response = await createApp(test.ctx).request("/", { method: "HEAD", headers: browser });
    expect(response.status).toBe(200);
  });
});

describe("app routes", () => {
  it("falls back to index.html for deep routes a browser opens", async () => {
    const response = await createApp(test.ctx).request("/recipe/12/cook", { headers: browser });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(html);
    expect(response.headers.get("Cache-Control")).toBe("no-cache");
  });

  it("answers 404 for a missing asset even when HTML is accepted", async () => {
    const response = await createApp(test.ctx).request("/assets/gone-AbCd1234.js", { headers: browser });
    expect(response.status).toBe(404);
  });

  it("answers 404 for requests that do not ask for HTML", async () => {
    const response = await createApp(test.ctx).request("/recipe/12", { headers: { Accept: "application/json" } });
    expect(response.status).toBe(404);
  });

  it("does not answer other methods", async () => {
    const response = await createApp(test.ctx).request("/recipe/12", { method: "POST", headers: browser });
    expect(response.status).toBe(404);
  });
});

describe("/api", () => {
  it("still reaches the API routes", async () => {
    const response = await createApp(test.ctx).request("/api/v1/health", { headers: browser });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "ok" });
  });

  it("answers unknown API paths with a JSON 404, never the app", async () => {
    for (const path of ["/api/nope", "/api/v1/nope", "/api"]) {
      const response = await createApp(test.ctx).request(path, { headers: browser });
      expect(response.status).toBe(404);
      expect(response.headers.get("Content-Type")).toContain("application/json");
      expect(await response.json()).toEqual({ error: "not_found" });
    }
  });
});

describe("configuration", () => {
  it("does not serve the app when web_dir is not set", async () => {
    const plain = createTestContext();
    try {
      const response = await createApp(plain.ctx).request("/", { headers: browser });
      expect(response.status).toBe(404);
    } finally {
      plain.cleanup();
    }
  });

  it("refuses a web_dir without index.html", () => {
    const empty = mkdtempSync(join(tmpdir(), "risu-webdir-empty-"));
    const broken = createTestContext({ RISU_SERVER_WEB_DIR: empty });
    try {
      expect(() => createApp(broken.ctx)).toThrow("no index.html");
    } finally {
      broken.cleanup();
      rmSync(empty, { recursive: true, force: true });
    }
  });
});
