import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { healthUrl } from "./healthUrl";
import { loadConfig } from "./loadConfig";

describe("healthUrl", () => {
  it("asks loopback when the server listens on every address", () => {
    expect(healthUrl({ host: "0.0.0.0", port: 3000 })).toBe("http://127.0.0.1:3000/api/v1/health");
    expect(healthUrl({ host: "::", port: 3000 })).toBe("http://127.0.0.1:3000/api/v1/health");
  });

  it("uses a configured address and port", () => {
    expect(healthUrl({ host: "10.0.0.5", port: 8080 })).toBe("http://10.0.0.5:8080/api/v1/health");
    expect(healthUrl({ host: "localhost", port: 8080 })).toBe("http://localhost:8080/api/v1/health");
  });

  it("puts an IPv6 address in brackets", () => {
    expect(healthUrl({ host: "fd00::5", port: 8080 })).toBe("http://[fd00::5]:8080/api/v1/health");
  });

  describe("with the config", () => {
    let dir: string;

    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), "risu-health-"));
    });

    afterEach(() => {
      rmSync(dir, { recursive: true, force: true });
    });

    it("follows a port set only in config.yaml", () => {
      writeFileSync(join(dir, "config.yaml"), "server:\n  port: 8080\n");
      const config = loadConfig({ RISU_SERVER_PUBLIC_URL: "https://recipes.example.com", RISU_STORAGE_DATA_DIR: dir });
      expect(healthUrl(config.server)).toBe("http://127.0.0.1:8080/api/v1/health");
    });
  });
});
