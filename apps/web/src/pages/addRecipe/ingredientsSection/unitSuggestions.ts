import { UNIT_IDS } from "@risu/shared/units";
import { unitLabel } from "@/utils/units/formatQuantity";

/** Units the app converts and translates, in the app language */
export function unitSuggestions(): string[] {
  return UNIT_IDS.map((id) => unitLabel(id, 1));
}
