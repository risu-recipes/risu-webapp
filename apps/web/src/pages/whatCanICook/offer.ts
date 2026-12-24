/** What a scope has for the picks */
export interface FoundCounts {
  matches: number;
  /** Recipes that miss more than the results list, when there are no matches */
  closest: number;
}

/** What the button under the picks leads to */
export interface Offer {
  kind: "showCount" | "showEveryone" | "showClosest";
  count: number;
  /** Set when only everyone's recipes have it */
  from?: "everyone";
}

/**
 * The best there is to show: matches of the chosen scope, then everyone's, then the closest recipes of the scope, then
 * everyone's closest. `everyone` is only known after the library was searched and has no matches. Null when there is nothing at all.
 */
export function offerOf(found: FoundCounts, everyone?: FoundCounts): Offer | null {
  if (found.matches > 0) return { kind: "showCount", count: found.matches };
  if (everyone && everyone.matches > 0) return { kind: "showEveryone", count: everyone.matches, from: "everyone" };
  if (found.closest > 0) return { kind: "showClosest", count: found.closest };
  if (everyone && everyone.closest > 0) return { kind: "showClosest", count: everyone.closest, from: "everyone" };
  return null;
}
