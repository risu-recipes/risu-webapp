import process from "node:process";
import { describe, expect, it } from "bun:test";
import root from "../../../../package.json";
import web from "../../../web/package.json";
import api from "../../package.json";
import { appVersion } from "./version";

describe("version", () => {
  it("is one version across the workspace, the root package.json being the source", () => {
    expect(api.version).toBe(root.version);
    expect(web.version).toBe(root.version);
  });

  it("is the package version unless the image sets RISU_VERSION", () => {
    expect(appVersion).toBe(process.env.RISU_VERSION?.trim() || root.version);
  });
});
