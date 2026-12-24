/** Whether all, some or none of the selected recipes have a category, a label or a collection */
export type Tick = "all" | "some" | "none";

/** What can be put on recipes, with the ones of the selected recipes that have it already */
export interface TickOption {
  id: string;
  name: string;
  holders: string[];
}

/** What was tapped, by the option's id; the others stay as they are */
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

/** A tap gives it to all recipes first, and takes it from all with the next */
export const afterTap = (tick: Tick): "all" | "none" => (tick === "all" ? "none" : "all");

/** Only what is different from before: what a recipe has already is not added to it again */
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
