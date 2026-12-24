import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { saveUpload } from "./saveUpload";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-upload-"));
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

const requestOf = (bytes: number) => new Request("http://x/", { method: "POST", body: new Uint8Array(bytes) });

it("saves the body and answers its size", async () => {
  const path = join(dir, "file");
  expect(await saveUpload(requestOf(70_000), path, 1)).toBe(70_000);
  expect(Bun.file(path).size).toBe(70_000);
});

// Every write to /dev/full fails as on a full disk; only Linux has it
it.if(process.platform === "linux")("fails with the error of the write, which nobody would hear of otherwise", async () => {
  const unheard: unknown[] = [];
  const listen = (error: unknown) => unheard.push(error);
  process.on("unhandledRejection", listen);
  const path = join(dir, "full");
  symlinkSync("/dev/full", path);
  await expect(saveUpload(requestOf(200_000), path, 1)).rejects.toThrow("ENOSPC");
  await Bun.sleep(20);
  process.off("unhandledRejection", listen);
  expect(unheard).toEqual([]);
});
