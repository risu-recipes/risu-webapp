import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { Place } from "../useEntryActions";
import type { DateRange } from "./planRange";

/** The sheet that is open on the plan page, if any */
export type PlanSheet =
  | { type: "menu"; entry: MealPlanEntry } |
  { type: "add"; place: Place; replaces?: MealPlanEntry } |
  { type: "move"; entry: MealPlanEntry } |
  { type: "fill"; range: DateRange | null } |
  { type: "list" } |
  null;
