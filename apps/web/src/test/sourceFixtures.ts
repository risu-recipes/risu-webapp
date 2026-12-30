import type { AdminSource } from "@risu/shared/source";
import { theMealDbKey } from "@risu/shared/source";

export function makeSource(patch: Partial<AdminSource> = {}): AdminSource {
  return {
    key: theMealDbKey,
    name: "TheMealDB",
    kind: "themealdb",
    address: null,
    isShown: true,
    hasApiKey: true,
    recipeCount: 669,
    languages: ["en"],
    unmatchedCount: 38,
    updatedAt: "2026-12-30T04:00:00.000Z",
    isUpdating: false,
    problem: null,
    ...patch,
  };
}
