import type { MealSlot } from "@risu/shared/category";
import type { AppLocale } from "@risu/shared/user";

interface FeedText {
  calendar: string;
  householdCalendar: (name: string) => string;
  servings: (count: string) => string;
  slots: Record<MealSlot, string>;
}

export const feedTexts: Record<AppLocale, FeedText> = {
  en: {
    calendar: "Meal plan",
    householdCalendar: (name) => `${name} meal plan`,
    servings: (count) => `Servings: ${count}`,
    slots: { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" },
  },
  de: {
    calendar: "Essensplan",
    householdCalendar: (name) => `Essensplan von ${name}`,
    servings: (count) => `Portionen: ${count}`,
    slots: { breakfast: "Frühstück", lunch: "Mittagessen", dinner: "Abendessen" },
  },
};

/** Default slots are translated, renamed ones kept */
export function feedSlotName(text: FeedText, slot: { name: string; key: MealSlot | null }): string {
  return slot.key ? text.slots[slot.key] : slot.name;
}
