import { UNIT_IDS } from "@risu/shared/units";
import { unitLabel } from "@/utils/units/formatQuantity";

/** The units the app converts and translates, named as people write them in the app language. */
export function unitSuggestions(): string[] {
  return UNIT_IDS.map((id) => unitLabel(id, 1));
}
