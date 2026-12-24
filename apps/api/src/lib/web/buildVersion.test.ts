import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { appVersion } from "../version";
import { buildVersion } from "./buildVersion";

let webDir: string;

beforeEach(() => {
  webDir = mkdtempSync(join(tmpdir(), "risu-build-"));
});

afterEach(() => {
  rmSync(webDir, { recursive: true, force: true });
});

const buildWith = (script: string) => {
  writeFileSync(join(webDir, "index.html"), `<script type="module" src="/assets/${script}"></script>`);
  return buildVersion(webDir);
};

describe("buildVersion", () => {
  it("is the release alone without a built web app (development)", () => {
    expect(buildVersion(undefined)).toBe(appVersion);
  });

  it("differs between two builds of the same release, and stays for the same one", () => {
    const first = buildWith("app-AAAA1111.js");
    expect(first.startsWith(`${appVersion}+`)).toBe(true);
    expect(buildWith("app-BBBB2222.js")).not.toBe(first);
    expect(buildWith("app-AAAA1111.js")).toBe(first);
  });
});
