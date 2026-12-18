import type { Category } from "@risu/shared/category";
import type { CategoryIconId } from "@risu/shared/visuals";
import type { LucideIcon } from "lucide-react";
import {
  Apple,
  Beef,
  Briefcase,
  CakeSlice,
  Carrot,
  ChefHat,
  Cherry,
  Coffee,
  Cookie,
  CookingPot,
  Croissant,
  Drumstick,
  EggFried,
  Fish,
  Flame,
  Hamburger,
  IceCreamCone,
  Martini,
  Milk,
  Nut,
  Pizza,
  Salad,
  Sandwich,
  Shrimp,
  Soup,
  Sprout,
  Star,
  UtensilsCrossed,
  Wheat,
  Wine,
} from "lucide-react";
import { i18n } from "../../i18n/i18n";

const ICON_COMPONENTS = {
  pot: CookingPot,
  chef: ChefHat,
  main: UtensilsCrossed,
  favourite: Star,
  work: Briefcase,
  egg: EggFried,
  pastry: Croissant,
  drink: Coffee,
  salad: Salad,
  sandwich: Sandwich,
  soup: Soup,
  pizza: Pizza,
  fish: Fish,
  poultry: Drumstick,
  meat: Beef,
  veggie: Carrot,
  bread: Wheat,
  spicy: Flame,
  snack: Cookie,
  dessert: CakeSlice,
  fruit: Apple,
  berries: Cherry,
  dairy: Milk,
  wine: Wine,
  cocktail: Martini,
  icecream: IceCreamCone,
  nuts: Nut,
  herb: Sprout,
  burger: Hamburger,
  seafood: Shrimp,
} satisfies Record<CategoryIconId, LucideIcon>;

export type CategoryIconKey = CategoryIconId;

/** The icons a category can use (all the ids of `@risu/shared/visuals`); only these are imported, so the bundle stays small. */
export const CATEGORY_ICONS = Object.fromEntries(
  Object.entries(ICON_COMPONENTS).map(([key, icon]) => [key, {
    icon,
    /** In the app language, read when shown. */
    get label() { return i18n.t(`categoryIcons.${key as CategoryIconKey}`); },
  }])
) as Record<CategoryIconKey, { readonly label: string; icon: LucideIcon }>;

export const CATEGORY_ICON_KEYS = Object.keys(CATEGORY_ICONS) as CategoryIconKey[];

/**
 * Colours a category can have: muted tones that fit the design. The hex values
 * mirror `--tint-*` in global.css (a test keeps them in step).
 */
const TINT_COLORS = {
  // Keys breakfast … snack are named after the categories they were first made for
  breakfast: "#e8b04a",
  sunflower: "#ecc94b",
  apricot: "#e08f56",
  coral: "#ec7f6d",
  dinner: "#d0684a",
  rose: "#d98c8c",
  dessert: "#c86b9e",
  fuchsia: "#d466c0",
  lavender: "#ab8ee6",
  work: "#8c7bd0",
  indigo: "#7b88e6",
  snack: "#5a9bd0",
  sky: "#4fb4e0",
  turquoise: "#3fbfb4",
  teal: "#4fa89c",
  mint: "#5fc795",
  lunch: "#7fae5a",
  lime: "#a8c94a",
} satisfies Record<string, string>;

export type CategoryTint = keyof typeof TINT_COLORS;

/** The grey of categories without a colour; mirrors `--tint-neutral` in global.css. */
export const NEUTRAL_TINT_COLOR = "#9a9a9a";

export const CATEGORY_TINTS = Object.fromEntries(
  Object.entries(TINT_COLORS).map(([key, color]) => [key, {
    color,
    /** In the app language, read when shown. */
    get label() { return i18n.t(`categoryTints.${key as CategoryTint}`); },
  }])
) as Record<CategoryTint, { readonly label: string; color: string }>;

export const CATEGORY_TINT_KEYS = Object.keys(CATEGORY_TINTS) as CategoryTint[];

/** The tint with this hex colour (any case), if it is one of ours. */
export function tintFromColor(hex: string): CategoryTint | undefined {
  return CATEGORY_TINT_KEYS.find((key) => CATEGORY_TINTS[key].color === hex.toLowerCase());
}

interface CategoryVisual {
  tint?: CategoryTint;
  icon: LucideIcon;
}

const isIconKey = (key: string): key is CategoryIconKey => Object.hasOwn(CATEGORY_ICONS, key);

/** The icon of a category id; the ones the app has no drawing for yet look like a pot. */
export function categoryIcon(icon: string): LucideIcon {
  return isIconKey(icon) ? CATEGORY_ICONS[icon].icon : CookingPot;
}

/** The look of a category from its icon id and tint. */
export function categoryVisualOf({ icon, tint }: Pick<Category, "icon" | "tint">): CategoryVisual {
  return { icon: categoryIcon(icon), ...(tint && { tint }) };
}

/** Icon and tint representing a recipe's type, from its first category. */
export function getCategoryVisual(categories: Category[] = []): CategoryVisual {
  const [first] = categories;
  return first ? categoryVisualOf(first) : { icon: CookingPot };
}
