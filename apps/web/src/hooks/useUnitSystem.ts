import type { UnitSystem } from "@risu/shared/units";
import { useAuth } from "../contexts/authContext";

/** Visitors see amounts as written */
export function useUnitSystem(): UnitSystem {
  return useAuth().user?.units ?? "original";
}
