import type { InstanceSettings } from "@risu/shared/instance";
import type { AppContext } from "../../context";
import { instanceSettingsSchema } from "@risu/shared/instance";
import { liveResources } from "@risu/shared/live";
import { eq } from "drizzle-orm";
import { instanceSettings } from "../../db/schema";
import { translateDefaultCategories } from "../categories/defaultCategories";
import { mailLocale } from "../email/templates";
import { translateDefaultLabels } from "../labels/defaultLabels";
import { publishInstanceChanged } from "./instanceEvents";

type Source = { db: AppContext["db"]; config: Pick<AppContext["config"], "defaults"> };

function fromConfig(config: Source["config"]): InstanceSettings {
  const { defaults } = config;
  return {
    instanceName: defaults.instance_name,
    defaultLanguage: defaults.language,
    registration: defaults.registration,
    publicContent: defaults.public_content,
  };
}

/** The current settings; settings never stored yet are seeded from config.defaults.* on first read */
export function readSettings({ db, config }: Source): InstanceSettings {
  const rows = db.select().from(instanceSettings).all();
  const stored = new Map(rows.map((row) => [row.key, row.value]));
  const seeds = fromConfig(config);
  const missing = Object.entries(seeds).filter(([key]) => !stored.has(key));
  if (missing.length > 0) {
    db.insert(instanceSettings)
      .values(missing.map(([key, value]) => ({ key, value: JSON.stringify(value) })))
      .onConflictDoNothing()
      .run();
  }
  const merged = Object.fromEntries(Object.entries(seeds).map(([key, seed]) => [key, stored.has(key) ? JSON.parse(stored.get(key)!) : seed]));
  return instanceSettingsSchema.parse(merged);
}

/**
 * Also renames the default categories and labels nobody renamed when the language changes. Logs which settings an
 * admin changed and to what (none of them is secret), so "who opened registration" has an answer.
 */
export function updateSettings(source: Source & Pick<AppContext, "live" | "log">, patch: Partial<InstanceSettings>, actorId?: string): InstanceSettings {
  const current = readSettings(source);
  const changes = Object.fromEntries(Object.entries(patch).filter(([key, value]) => current[key as keyof InstanceSettings] !== value));
  const before = mailLocale(undefined, current.defaultLanguage);
  const after = patch.defaultLanguage === undefined ? before : mailLocale(undefined, patch.defaultLanguage);
  const translated = source.db.transaction((tx) => {
    for (const [key, value] of Object.entries(patch)) {
      tx.update(instanceSettings).set({ value: JSON.stringify(value) }).where(eq(instanceSettings.key, key)).run();
    }
    return before === after ? { categories: false, labels: false } : { categories: translateDefaultCategories(tx, before, after), labels: translateDefaultLabels(tx, before, after) };
  });
  if (Object.keys(changes).length > 0) {
    source.log.info("admin", "Changed the instance settings", { ...(actorId ? { actorId } : {}), changes });
  }
  if (translated.categories) {
    publishInstanceChanged(source, liveResources.categories);
  }
  if (translated.labels) {
    publishInstanceChanged(source, liveResources.labels);
  }
  return readSettings(source);
}
