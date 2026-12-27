import { entryMemory } from "./entryMemory";

interface PlanMonth {
  /** A date in the month that was shown */
  shown?: string;
  /** The day that was picked */
  picked?: string;
}

/** Where the person was in the month of the meal plan, so going back from the recipe of a past day shows that day again */
export const rememberedPlanMonth = entryMemory<PlanMonth>("risu.planMonth");
