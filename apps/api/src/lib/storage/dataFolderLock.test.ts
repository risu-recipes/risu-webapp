import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { DataFolderInUseError, lockDataFolder } from "./dataFolderLock";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-lock-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** Another process that takes the folder, says so, and holds it until its input closes */
function otherServer(dataDir: string) {
  const script = `import { lockDataFolder } from ${JSON.stringify(join(import.meta.dirname, "dataFolderLock.ts"))};
try { lockDataFolder(${JSON.stringify(dataDir)}); console.log("taken"); } catch (error) { console.log(error.name); process.exit(3); }
for await (const _ of Bun.stdin.stream()) {}`;
  const child = Bun.spawn([process.execPath, "-e", script], { stdin: "pipe", stdout: "pipe", stderr: "inherit" });
  const reader = child.stdout.getReader();
  const firstLine = async () => new TextDecoder().decode((await reader.read()).value).trim();
  return { child, firstLine };
}

describe("the lock on the data folder", () => {
  it("makes the folder when it is not there yet, and can be given back and taken again", () => {
    const dataDir = join(dir, "new", "data");
    const first = lockDataFolder(dataDir);
    first.release();
    first.release();
    lockDataFolder(dataDir).release();
  });

  it("refuses a second server while the first one runs, also in the same process", () => {
    const first = lockDataFolder(dir);
    expect(() => lockDataFolder(dir)).toThrow(DataFolderInUseError);
    expect(() => lockDataFolder(dir)).toThrow(`Another Risu server is using the data folder ${dir}`);
    first.release();
  });

  it("refuses a server of another process, and is free again when that one is killed", async () => {
    const other = otherServer(dir);
    expect(await other.firstLine()).toBe("taken");
    expect(() => lockDataFolder(dir)).toThrow(DataFolderInUseError);
    other.child.kill("SIGKILL");
    await other.child.exited;
    lockDataFolder(dir).release();
  });

  it("is refused to another process while this one has it", async () => {
    const mine = lockDataFolder(dir);
    const other = otherServer(dir);
    expect(await other.firstLine()).toBe("DataFolderInUseError");
    expect(await other.child.exited).toBe(3);
    mine.release();
  });
});
