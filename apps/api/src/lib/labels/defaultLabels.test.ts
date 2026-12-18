import { afterEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createContext } from "../../createContext";
import { closeDatabase } from "../../db/connection";
import { labels } from "../../db/schema";
import { createTestContext } from "../../test/createTestContext";
import { updateSettings } from "../instance/settings";
import { seedDefaultLabels } from "./defaultLabels";
import { listLabels } from "./labels";

let test: ReturnType<typeof createTestContext>;

afterEach(() => {
  test.cleanup();
});

describe("default labels", () => {
  it("are today's four statuses, in order, with a stable key and a flag for To try", () => {
    test = createTestContext();
    expect(listLabels(test.ctx.db).map((label) => [label.text, label.icon])).toEqual([
      ["New", "sparkles"],
      ["Verified", "badge"],
      ["Needs work", "wrench"],
      ["To try", "flag"],
    ]);
    const keys = test.ctx.db.select({ key: labels.key, position: labels.position }).from(labels).all();
    expect(keys.sort((a, b) => a.position - b.position).map((row) => row.key)).toEqual(["new", "verified", "needsWork", "toTry"]);
  });

  it("are written in the instance language, and follow a change of it while nobody renamed them", () => {
    test = createTestContext({ RISU_DEFAULTS_LANGUAGE: "de" });
    expect(listLabels(test.ctx.db).map((label) => label.text)).toEqual(["Neu", "Bewährt", "Überarbeiten", "Ausprobieren"]);
    test.ctx.db.update(labels).set({ text: "Später" }).where(eq(labels.key, "toTry")).run();
    updateSettings(test.ctx, { defaultLanguage: "en" });
    expect(listLabels(test.ctx.db).map((label) => label.text)).toEqual(["New", "Verified", "Needs work", "Später"]);
  });

  it("are created once, not again after the admin deleted them all", () => {
    test = createTestContext();
    test.ctx.db.delete(labels).run();
    seedDefaultLabels(test.ctx.db, "en");
    expect(listLabels(test.ctx.db)).toHaveLength(0);
    const restarted = createContext(test.ctx.config);
    expect(listLabels(restarted.ctx.db)).toHaveLength(0);
    closeDatabase(restarted.ctx.db);
  });

  it("are not added next to labels that exist already", () => {
    test = createTestContext();
    test.ctx.db.delete(labels).run();
    test.ctx.db.$client.run("DELETE FROM instance_settings WHERE key = 'labelsSeeded'");
    test.ctx.db.insert(labels).values({ text: "Mine", color: "sky", icon: "star", position: 0 }).run();
    seedDefaultLabels(test.ctx.db, "en");
    expect(listLabels(test.ctx.db).map((label) => label.text)).toEqual(["Mine"]);
  });
});
