// @vitest-environment node
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { precompress } from "./precompress";

type Hooks = { configResolved: (config: { build: { outDir: string } }) => void; closeBundle: () => Promise<void> };

function pluginFor(outDir: string): Hooks {
  const plugin = precompress() as unknown as Hooks;
  plugin.configResolved({ build: { outDir } });
  return plugin;
}

let dir: string | undefined;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

describe("precompress", () => {
  it("writes .br and .gz copies of large text assets only", async () => {
    dir = mkdtempSync(join(tmpdir(), "precompress-"));
    writeFileSync(join(dir, "app.js"), "x".repeat(4096));
    writeFileSync(join(dir, "tiny.js"), "x");
    await pluginFor(dir).closeBundle();
    expect(existsSync(join(dir, "app.js.br"))).toBe(true);
    expect(existsSync(join(dir, "app.js.gz"))).toBe(true);
    expect(existsSync(join(dir, "tiny.js.br"))).toBe(false);
  });

  it("does nothing when the build wrote no output, so the build's own error shows", async () => {
    await expect(pluginFor(join(tmpdir(), "precompress-missing-dir")).closeBundle()).resolves.toBeUndefined();
  });
});
