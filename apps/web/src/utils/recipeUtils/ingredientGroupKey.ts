import type { Recipe } from "@/models/recipe";

/** Groups have no id, and unnamed groups share the name "": the first ingredient's id tells them apart */
export const ingredientGroupKey = ({ name, ingredients }: Recipe["ingredientCategories"][number]): string => ingredients[0]?.id ?? `empty-${name}`;
