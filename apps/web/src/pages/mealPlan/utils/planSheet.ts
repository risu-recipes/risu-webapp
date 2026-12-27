import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { Place } from "../useEntryActions";
import type { DateRange } from "./planRange";

export type PlanSheet =
  | { type: "menu"; entry: MealPlanEntry } |
  { type: "add"; place: Place; replaces?: MealPlanEntry } |
  { type: "move"; entry: MealPlanEntry } |
  { type: "fill"; range: DateRange | null } |
  { type: "list" } |
  null;
