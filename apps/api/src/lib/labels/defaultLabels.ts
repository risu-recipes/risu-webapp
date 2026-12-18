import type { DefaultLabelKey, LabelInput } from "@risu/shared/label";
import type { Db } from "../../db/connection";
import type { MailLocale } from "../email/templates";
import type { Tx } from "../instance/seedOnce";
import { and, count, eq } from "drizzle-orm";
import { labels } from "../../db/schema";
import { seedOnce } from "../instance/seedOnce";

export const labelsSeededKey = "labelsSeeded";

// The four values of today's recipe `status`; "To try" gets a flag so it does not look like the save button
const looks: (Omit<LabelInput, "text"> & { key: DefaultLabelKey })[] = [
  { key: "new", color: "breakfast", icon: "sparkles" },
  { key: "verified", color: "snack", icon: "badge" },
  { key: "needsWork", color: "coral", icon: "wrench" },
  { key: "toTry", color: "lunch", icon: "flag" },
];

const texts: Record<MailLocale, Record<DefaultLabelKey, string>> = {
  en: { new: "New", verified: "Verified", needsWork: "Needs work", toTry: "To try" },
  de: { new: "Neu", verified: "Bewährt", needsWork: "Überarbeiten", toTry: "Ausprobieren" },
};

/** The four default labels in the instance language on a fresh instance; never again once they were created or removed */
export function seedDefaultLabels(db: Db, locale: MailLocale): void {
  seedOnce(
    db,
    labelsSeededKey,
    (tx) => (tx.select({ value: count() }).from(labels).get()?.value ?? 0) === 0,
    (tx) => {
      tx.insert(labels).values(looks.map((label, position) => ({ ...label, text: texts[locale][label.key], position }))).run();
    }
  );
}

/** Renames the default labels nobody renamed into another language. Returns whether any changed */
export function translateDefaultLabels(db: Tx, from: MailLocale, to: MailLocale): boolean {
  let changed = false;
  for (const { key } of looks) {
    const updated = db.update(labels).set({ text: texts[to][key] }).where(and(eq(labels.key, key), eq(labels.text, texts[from][key]))).returning({ id: labels.id }).all();
    changed ||= updated.length > 0;
  }
  return changed;
}
