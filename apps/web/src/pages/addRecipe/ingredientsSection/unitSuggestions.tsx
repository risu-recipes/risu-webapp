import type { FC } from "react";
import { unitSuggestions } from "../../../utils/units/unitSuggestions";

export const UNIT_LIST_ID = "unit-suggestions";

/** The list the unit fields suggest from; the units stay free text. */
export const UnitSuggestions: FC = () => (
  <datalist id={UNIT_LIST_ID}>
    {unitSuggestions().map((unit) => (
      <option key={unit} value={unit} />
    ))}
  </datalist>
);
