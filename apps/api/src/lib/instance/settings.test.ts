import { afterEach, describe, expect, it } from "bun:test";
import { createTestContext } from "../../test/createTestContext";
import { readSettings, updateSettings } from "./settings";

let test: ReturnType<typeof createTestContext>;

afterEach(() => {
  test.cleanup();
});

describe("instance settings", () => {
  it("seeds missing settings from the config on first read and keeps them afterwards", () => {
    test = createTestContext({ RISU_DEFAULTS_INSTANCE_NAME: "Seeded" });
    expect(readSettings(test.ctx).instanceName).toBe("Seeded");
    // The "seeded" marks of the default categories and labels, the food list recipes were matched with and the version of the app share the table
    expect(test.ctx.db.$client.query("SELECT count(*) AS n FROM instance_settings WHERE key NOT LIKE '%Seeded' AND key NOT IN ('foodsMatchedVersion', 'appVersion')").get()).toEqual({ n: 4 });

    // A later config change does not override what was seeded
    const changed = { ...test.ctx, config: { ...test.ctx.config, defaults: { ...test.ctx.config.defaults, instance_name: "Other" } } };
    expect(readSettings(changed).instanceName).toBe("Seeded");
  });

  it("updates only the given settings", () => {
    test = createTestContext();
    const result = updateSettings(test.ctx, { registration: "open" });
    expect(result).toEqual({ instanceName: "Risu", defaultLanguage: "en", registration: "open", publicContent: false });
    expect(readSettings(test.ctx).registration).toBe("open");
  });

  it("logs who changed which settings to what, leaving out the unchanged ones", () => {
    test = createTestContext();
    updateSettings(test.ctx, { registration: "open", instanceName: "Risu" }, "admin-1");
    expect(test.logs.filter((entry) => entry.area === "admin")).toEqual([
      expect.objectContaining({ level: "info", message: "Changed the instance settings", fields: { actorId: "admin-1", changes: { registration: "open" } } }),
    ]);
    updateSettings(test.ctx, { registration: "open" }, "admin-1");
    expect(test.logs.filter((entry) => entry.area === "admin")).toHaveLength(1);
  });
});
