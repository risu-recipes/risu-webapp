import type { UnitSystem } from "@risu/shared/units";
import { useAuth } from "../contexts/authContext";

/** How amounts are shown: the signed-in user's choice from the settings; visitors see them as written. */
export function useUnitSystem(): UnitSystem {
  return useAuth().user?.units ?? "original";
}
