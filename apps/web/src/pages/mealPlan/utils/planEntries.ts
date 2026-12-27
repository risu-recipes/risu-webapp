import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { DateRange } from "./planRange";
import { i18n } from "@/i18n/i18n";

export type EntryIndex = ReadonlyMap<string, MealPlanEntry>;

export const placeKey = (date: string, slotId: string) => `${date}|${slotId}`;

/** Works because a slot of a day holds at most one entry */
export function indexEntries(entries: MealPlanEntry[]): EntryIndex {
  return new Map(entries.map((entry) => [placeKey(entry.date, entry.slotId), entry]));
}

export function entryAt(index: EntryIndex, date: string, slotId: string): MealPlanEntry | undefined {
  return index.get(placeKey(date, slotId));
}

/** The slots that have an entry on the day, in slot order (the dots of the month view) */
export function plannedSlots(index: EntryIndex, date: string, slots: MealPlanSlot[]): MealPlanSlot[] {
  return slots.filter((slot) => index.has(placeKey(date, slot.id)));
}

/** Returns "unknown" for a day outside the loaded `range`, whose slots the index cannot tell */
export function moveOutcome(index: EntryIndex, range: DateRange, entry: MealPlanEntry, date: string, slotId: string): "same" | "move" | "swap" | "unknown" {
  if (entry.date === date && entry.slotId === slotId) return "same";
  if (date < range.from || date > range.to) return "unknown";
  return entryAt(index, date, slotId) ? "swap" : "move";
}

/** A default slot is translated as long as it keeps its original name */
export function slotLabel(slot: Pick<MealPlanSlot, "name" | "key">): string {
  return slot.key ? i18n.t(`common:mealSlots.${slot.key}`) : slot.name;
}

/** One tint per slot, as many as `maxSlots` allows, so no two slots of a plan share a colour */
const slotTints = ["breakfast", "lunch", "dinner", "snack", "dessert", "teal", "lavender", "rose"] as const;

/** Follows slot order, so a slot keeps its colour */
export function slotTint(slots: MealPlanSlot[], slotId: string): (typeof slotTints)[number] {
  return slotTints[Math.max(0, slots.findIndex((slot) => slot.id === slotId)) % slotTints.length];
}
