import { entryMemory } from "./entryMemory";

interface PlanMonth {
  /** A date in the month that was shown */
  shown?: string;
  /** The day that was picked */
  picked?: string;
}

/** So going back from a past day's recipe shows that day again */
export const rememberedPlanMonth = entryMemory<PlanMonth>("risu.planMonth");
