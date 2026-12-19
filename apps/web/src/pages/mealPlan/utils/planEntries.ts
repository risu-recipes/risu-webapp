import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { DateRange } from "./planRange";
import { i18n } from "../../../i18n/i18n";

export type EntryIndex = ReadonlyMap<string, MealPlanEntry>;

const keyOf = (date: string, slotId: string) => `${date}|${slotId}`;

/** The entries by place: a slot of a day holds at most one */
export function indexEntries(entries: MealPlanEntry[]): EntryIndex {
  return new Map(entries.map((entry) => [keyOf(entry.date, entry.slotId), entry]));
}

export function entryAt(index: EntryIndex, date: string, slotId: string): MealPlanEntry | undefined {
  return index.get(keyOf(date, slotId));
}

/** How many of the slots have an entry on the day */
export function plannedCount(index: EntryIndex, date: string, slots: MealPlanSlot[]): number {
  return slots.filter((slot) => index.has(keyOf(date, slot.id))).length;
}

/** The slots that have an entry on the day, in slot order (the dots of the month view) */
export function plannedSlots(index: EntryIndex, date: string, slots: MealPlanSlot[]): MealPlanSlot[] {
  return slots.filter((slot) => index.has(keyOf(date, slot.id)));
}

/**
 * What moving an entry to a place does: nothing (same place), a move into a free slot, a swap with what is
 * there, or "unknown" for a day outside the loaded `range`, whose slots the index cannot tell
 */
export function moveOutcome(index: EntryIndex, range: DateRange, entry: MealPlanEntry, date: string, slotId: string): "same" | "move" | "swap" | "unknown" {
  if (entry.date === date && entry.slotId === slotId) return "same";
  if (date < range.from || date > range.to) return "unknown";
  return entryAt(index, date, slotId) ? "swap" : "move";
}

/** The slot's name: the translated one for a default slot that kept its name, what the household called it otherwise */
export function slotLabel(slot: Pick<MealPlanSlot, "name" | "key">): string {
  return slot.key ? i18n.t(`common:mealSlots.${slot.key}`) : slot.name;
}

/** One tint per slot, as many as `maxSlots` allows, so no two slots of a plan share a colour */
const slotTints = ["breakfast", "lunch", "dinner", "snack", "dessert", "teal", "lavender", "rose"] as const;

/** The tint of the slot's dot in the month view; follows the slot order, so a slot keeps its colour */
export function slotTint(slots: MealPlanSlot[], slotId: string): (typeof slotTints)[number] {
  return slotTints[Math.max(0, slots.findIndex((slot) => slot.id === slotId)) % slotTints.length];
}
