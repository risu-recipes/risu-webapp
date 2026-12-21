import { Buffer } from "node:buffer";
import { describe, expect, it } from "bun:test";
import { zipOf } from "../../test/zips";
import { isSafeEntryName, looksLikeZip, openZip, ZipError } from "./zipReader";

const roomy = () => ({ entries: 1000, bytes: 10_000_000 });

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
    return undefined;
  } catch (error) {
    return error instanceof ZipError ? error.code : `not a ZipError: ${String(error)}`;
  }
}

describe("isSafeEntryName", () => {
  it("refuses names that could leave a folder", () => {
    expect(["a.json", "recipes/a/a.json", "a..b/c"].map(isSafeEntryName)).toEqual([true, true, true]);
    expect(["../a", "a/../../b", "/etc/passwd", "C:/x", "a\\..\\b", "", "a\0b"].map(isSafeEntryName)).toEqual([false, false, false, false, false, false, false]);
  });
});

describe("openZip", () => {
  it("lists the files and reads them", async () => {
    const zip = await openZip(await zipOf({ "a.txt": "hello", "b/c.json": { x: 1 } }), roomy());
    expect(zip.entries.map((entry) => [entry.name, entry.size])).toEqual([["a.txt", 5], ["b/c.json", 7]]);
    expect(zip.has("a.txt")).toBe(true);
    expect(new TextDecoder().decode(await zip.read("a.txt", 100))).toBe("hello");
    expect(await codeOf(zip.read("missing", 100))).toBe("damaged");
    zip.close();
  });

  it("says what opening it took from the budget, folders included, so it can be opened again for exactly that", async () => {
    const bytes = await zipOf({ "a/": "", "a/b.txt": "hello", "c/": "" });
    const budget = roomy();
    const zip = await openZip(bytes, budget);
    expect(zip.entries.map((entry) => entry.name)).toEqual(["a/b.txt"]);
    expect(zip.spent).toEqual({ entries: 3, bytes: 5 });
    expect(budget).toEqual({ entries: 997, bytes: 10_000_000 - 5 });
    zip.close();
    (await openZip(bytes, { ...zip.spent })).close();
    expect(await codeOf(openZip(bytes, { entries: 2, bytes: 5 }))).toBe("too_many_entries");
  });

  it("refuses to read an entry larger than asked", async () => {
    const zip = await openZip(await zipOf({ "a.txt": "x".repeat(1000) }), roomy());
    expect(await codeOf(zip.read("a.txt", 999))).toBe("too_large");
    zip.close();
  });

  it("spends one budget on all zips of an upload", async () => {
    const budget = { entries: 3, bytes: 10_000 };
    (await openZip(await zipOf({ a: "1", b: "2" }), budget)).close();
    expect(budget).toEqual({ entries: 1, bytes: 9998 });
    expect(await codeOf(openZip(await zipOf({ c: "3", d: "4" }), budget))).toBe("too_many_entries");
  });

  it("refuses a zip that claims to unpack to more than the budget", async () => {
    expect(await codeOf(openZip(await zipOf({ "big.txt": "x".repeat(5000) }), { entries: 10, bytes: 4999 }))).toBe("too_large");
  });

  it("stops an entry that unpacks to more than it declared", async () => {
    const bytes = await zipOf({ "a.txt": "x".repeat(1000) });
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let at = 0; at + 4 <= bytes.byteLength; at++) {
      if (view.getUint32(at, true) === 0x04034B50) {
        view.setUint32(at + 22, 10, true);
      } else if (view.getUint32(at, true) === 0x02014B50) {
        view.setUint32(at + 24, 10, true);
      }
    }
    const zip = await openZip(bytes, roomy());
    expect(await codeOf(zip.read("a.txt", 100_000))).toBeDefined();
    zip.close();
  });

  it("refuses a zip with a name that leaves its folder", async () => {
    const bytes = Buffer.from(await zipOf({ "aa/x": "1" }));
    for (let at = bytes.indexOf("aa/x"); at !== -1; at = bytes.indexOf("aa/x", at + 1)) {
      bytes.write("../x", at);
    }
    expect(await codeOf(openZip(new Uint8Array(bytes), roomy()))).toBe("unsafe_name");
  });

  it("refuses what is no zip", async () => {
    expect(await codeOf(openZip(new TextEncoder().encode("no zip at all"), roomy()))).toBe("damaged");
  });
});

describe("looksLikeZip", () => {
  it("knows a zip by its first bytes", async () => {
    expect(looksLikeZip(await zipOf({ a: "1" }))).toBe(true);
    expect(looksLikeZip(await zipOf({}))).toBe(true);
    expect(looksLikeZip(new TextEncoder().encode("{}"))).toBe(false);
  });
});
