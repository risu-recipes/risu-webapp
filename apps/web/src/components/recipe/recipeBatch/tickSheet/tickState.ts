export type Tick = "all" | "some" | "none";

export interface TickOption {
  id: string;
  name: string;
  holders: string[];
}

/** By option id; others stay as they are */
export type Chosen = Record<string, "all" | "none">;

export interface TickLink {
  id: string;
  recipeIds: string[];
}

export function tickOf(option: TickOption, chosen: Chosen, total: number): Tick {
  if (chosen[option.id]) return chosen[option.id]!;
  if (option.holders.length === 0) return "none";
  return option.holders.length === total ? "all" : "some";
}

/** A first tap adds to all recipes, the next removes from all */
export const afterTap = (tick: Tick): "all" | "none" => (tick === "all" ? "none" : "all");

/** Skips what a recipe already has */
export function changesOf(options: TickOption[], chosen: Chosen, recipeIds: string[]): { add: TickLink[]; remove: TickLink[] } {
  const linksFor = (choice: "all" | "none", idsOf: (option: TickOption) => string[]) =>
    options
      .filter((option) => chosen[option.id] === choice)
      .map((option) => ({ id: option.id, recipeIds: idsOf(option) }))
      .filter((link) => link.recipeIds.length > 0);
  return {
    add: linksFor("all", (option) => recipeIds.filter((id) => !option.holders.includes(id))),
    remove: linksFor("none", (option) => option.holders),
  };
}
