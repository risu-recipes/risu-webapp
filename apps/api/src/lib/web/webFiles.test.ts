import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { cacheControl, isAppRoute, pickEncoding, resolveWebFile } from "./webFiles";

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "risu-web-")));
  mkdirSync(join(root, "assets"));
  writeFileSync(join(root, "index.html"), "<html></html>");
  writeFileSync(join(root, "assets", "app-AbCd1234.js"), "x");
  writeFileSync(join(root, "assets", "app-AbCd1234.js.br"), "br");
  writeFileSync(join(root, "assets", "app-AbCd1234.js.gz"), "gz");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("cacheControl", () => {
  it("never caches index.html without asking the server", () => {
    expect(cacheControl("index.html")).toBe("no-cache");
  });

  it("keeps hashed assets for a year", () => {
    expect(cacheControl("assets/app-AbCd1234.js")).toBe("public, max-age=31536000, immutable");
    expect(cacheControl("assets/font-a_b-c123.woff2")).toBe("public, max-age=31536000, immutable");
  });

  it("gives other files a short lifetime", () => {
    expect(cacheControl("favicon.svg")).toBe("public, max-age=3600");
  });
});

describe("resolveWebFile", () => {
  it("finds files and maps / to index.html", () => {
    expect(resolveWebFile(root, "/assets/app-AbCd1234.js")).toBe(join(root, "assets", "app-AbCd1234.js"));
    expect(resolveWebFile(root, "/")).toBe(join(root, "index.html"));
  });

  it("returns nothing for missing files and folders", () => {
    expect(resolveWebFile(root, "/nope.js")).toBeUndefined();
    expect(resolveWebFile(root, "/assets")).toBeUndefined();
  });

  it("does not leave the root", () => {
    writeFileSync(join(root, "..", "risu-web-secret.txt"), "secret");
    try {
      expect(resolveWebFile(root, "/../risu-web-secret.txt")).toBeUndefined();
      expect(resolveWebFile(root, "/%2e%2e/risu-web-secret.txt")).toBeUndefined();
    } finally {
      rmSync(join(root, "..", "risu-web-secret.txt"));
    }
  });

  it("rejects bad encodings and null bytes", () => {
    expect(resolveWebFile(root, "/%E0%A4%A")).toBeUndefined();
    expect(resolveWebFile(root, "/index.html%00")).toBeUndefined();
  });
});

describe("pickEncoding", () => {
  const file = () => join(root, "assets", "app-AbCd1234.js");

  it("prefers brotli, then gzip", () => {
    expect(pickEncoding(file(), "gzip, deflate, br")).toEqual({ path: `${file()}.br`, encoding: "br" });
    expect(pickEncoding(file(), "gzip;q=1.0")).toEqual({ path: `${file()}.gz`, encoding: "gzip" });
  });

  it("leaves out an encoding the request refuses with q=0", () => {
    expect(pickEncoding(file(), "br;q=0, gzip")).toEqual({ path: `${file()}.gz`, encoding: "gzip" });
    expect(pickEncoding(file(), "br;q=0, gzip;q=0")).toEqual({ path: file() });
  });

  it("sends the plain file when nothing fits", () => {
    expect(pickEncoding(file(), "")).toEqual({ path: file() });
    expect(pickEncoding(join(root, "index.html"), "br")).toEqual({ path: join(root, "index.html") });
  });
});

describe("isAppRoute", () => {
  it("is true for page navigations", () => {
    expect(isAppRoute("/recipe/1", "text/html,application/xhtml+xml,*/*;q=0.8")).toBe(true);
  });

  it("is false for other requests and for missing assets", () => {
    expect(isAppRoute("/recipe/1", "application/json")).toBe(false);
    expect(isAppRoute("/recipe/1", "")).toBe(false);
    expect(isAppRoute("/assets/old-AbCd1234.js", "text/html")).toBe(false);
  });
});
