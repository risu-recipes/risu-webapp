import type { SortConfig } from "../../../utils/recipeUtils/sortUtils";
import { i18n } from "../../../i18n/i18n";
import { RecipeSortTypes } from "../../../utils/recipeUtils/sortUtils";

export type SortPresetId = "newest" | "rating" | "quickest" | "title";

export interface SortPreset {
  id: SortPresetId;
  /** In the app language, read when shown. */
  readonly label: string;
  /** Used in the count line, e.g. "24 recipes · newest first"; in the app language. */
  readonly summary: string;
  sort: SortConfig;
}

/** A preset whose label and summary follow the app language. */
function preset(id: SortPresetId, sort: SortConfig): SortPreset {
  return {
    id,
    get label() { return i18n.t(`home:sort.presets.${id}`); },
    get summary() { return i18n.t(`home:sort.summaries.${id}`); },
    sort,
  };
}

export const SORT_PRESETS: SortPreset[] = [
  preset("newest", { type: RecipeSortTypes.createdOn, direction: false }),
  preset("rating", { type: RecipeSortTypes.rating, direction: false }),
  preset("quickest", { type: RecipeSortTypes.totalTime, direction: true }),
  preset("title", { type: RecipeSortTypes.title, direction: true }),
];

/** The preset matching a sort config; URLs can hold sorts that match none. */
export const findSortPreset = (sort: SortConfig): SortPreset | undefined =>
  SORT_PRESETS.find(
    (p) => p.sort.type === sort.type && p.sort.direction === sort.direction
  );
