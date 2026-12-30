import type { FoodContent } from "@risu/shared/foods/contents";

interface ContentSources {
  own: FoodContent[] | null;
  builtIn: FoodContent[] | null;
  /** The parent's, already worked out over its own parents */
  parent: FoodContent[] | null;
}

/** As the server works it out: the food's own contents, else the built-in ones, else its parent's */
export function shownContents({ own, builtIn, parent }: ContentSources): { contents: FoodContent[] | null; isInherited: boolean } {
  const contents = own ?? builtIn;
  return contents ? { contents, isInherited: false } : { contents: parent, isInherited: parent !== null };
}
