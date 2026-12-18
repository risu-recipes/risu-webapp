import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createDiskStorage, InvalidKeyError, resolveKey } from "./diskStorage";

let dir: string;
let root: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-storage-"));
  root = join(dir, "images");
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const bytes = (...values: number[]) => new Uint8Array(values);

describe("resolveKey", () => {
  it("resolves inside the root", () => {
    expect(resolveKey(root, "recipes/r1/cover.webp")).toBe(join(root, "recipes", "r1", "cover.webp"));
  });

  it.each([
    "",
    "../secret",
    "recipes/../../secret",
    "/etc/passwd",
    "recipes//cover.webp",
    "./cover.webp",
    "recipes/",
    "..\\secret",
    "a\0b",
    "..",
    ".",
  ])("rejects %j", (key) => {
    expect(() => resolveKey(root, key)).toThrow(InvalidKeyError);
  });
});

describe("disk storage", () => {
  it("writes and reads an object with its size and content type", async () => {
    const storage = createDiskStorage(root);
    await storage.put("recipes/r1/cover.webp", bytes(1, 2, 3), "image/webp");
    const object = await storage.get("recipes/r1/cover.webp");
    expect(object?.size).toBe(3);
    expect(object?.contentType).toBe("image/webp");
    expect(new Uint8Array(await new Response(object!.body).arrayBuffer())).toEqual(bytes(1, 2, 3));
  });

  it("overwrites an existing object and leaves no temporary file", async () => {
    const storage = createDiskStorage(root);
    await storage.put("a/b.webp", bytes(1), "image/webp");
    await storage.put("a/b.webp", bytes(9, 9), "image/webp");
    expect((await storage.get("a/b.webp"))?.size).toBe(2);
    expect(readdirSync(join(root, "a"))).toEqual(["b.webp"]);
  });

  it("returns null for a missing object", async () => {
    const storage = createDiskStorage(root);
    expect(await storage.get("nope.webp")).toBeNull();
    expect(await storage.exists("nope.webp")).toBe(false);
  });

  it("reports existing objects, but not folders", async () => {
    const storage = createDiskStorage(root);
    await storage.put("recipes/r1/cover.webp", bytes(1), "image/webp");
    expect(await storage.exists("recipes/r1/cover.webp")).toBe(true);
    expect(await storage.exists("recipes/r1")).toBe(false);
  });

  it("deletes one object and tolerates a missing one", async () => {
    const storage = createDiskStorage(root);
    await storage.put("a.webp", bytes(1), "image/webp");
    await storage.delete("a.webp");
    expect(await storage.exists("a.webp")).toBe(false);
    await storage.delete("a.webp");
  });

  it("deletes a whole folder and nothing around it", async () => {
    const storage = createDiskStorage(root);
    await storage.put("recipes/r1/cover.webp", bytes(1), "image/webp");
    await storage.put("recipes/r1/steps/s1.webp", bytes(1), "image/webp");
    await storage.put("recipes/r10/cover.webp", bytes(1), "image/webp");
    await storage.put("avatars/u1.webp", bytes(1), "image/webp");
    await storage.deletePrefix("recipes/r1");
    expect(existsSync(join(root, "recipes", "r1"))).toBe(false);
    expect(await storage.exists("recipes/r10/cover.webp")).toBe(true);
    expect(await storage.exists("avatars/u1.webp")).toBe(true);
    await storage.deletePrefix("recipes/r1");
  });

  it("refuses to delete the root or leave it", async () => {
    const storage = createDiskStorage(root);
    mkdirSync(root, { recursive: true });
    writeFileSync(join(dir, "outside.txt"), "x");
    await expect(storage.deletePrefix("")).rejects.toThrow(InvalidKeyError);
    await expect(storage.deletePrefix("..")).rejects.toThrow(InvalidKeyError);
    await expect(storage.delete("../outside.txt")).rejects.toThrow(InvalidKeyError);
    await expect(storage.put("../outside.txt", bytes(1), "image/webp")).rejects.toThrow(InvalidKeyError);
    await expect(storage.get("../outside.txt")).rejects.toThrow(InvalidKeyError);
    expect(existsSync(join(dir, "outside.txt"))).toBe(true);
  });
});
