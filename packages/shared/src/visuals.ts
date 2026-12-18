// The look of categories and labels: the ids the API accepts and the web maps to icons and colours

/**
 * Icons of a category, named after what they show. The first 20 are today's ids (kept, so moved data
 * stays valid); the rest are new. Each maps to the lucide-react icon noted next to it.
 */
export const categoryIconIds = [
  "pot", // CookingPot
  "chef", // ChefHat
  "main", // UtensilsCrossed
  "favourite", // Star
  "work", // Briefcase
  "egg", // EggFried
  "pastry", // Croissant
  "drink", // Coffee
  "salad", // Salad
  "sandwich", // Sandwich
  "soup", // Soup
  "pizza", // Pizza
  "fish", // Fish
  "poultry", // Drumstick
  "meat", // Beef
  "veggie", // Carrot
  "bread", // Wheat
  "spicy", // Flame
  "snack", // Cookie
  "dessert", // CakeSlice
  "fruit", // Apple
  "berries", // Cherry
  "dairy", // Milk
  "wine", // Wine
  "cocktail", // Martini
  "icecream", // IceCreamCone
  "nuts", // Nut
  "herb", // Sprout
  "burger", // Hamburger
  "seafood", // Shrimp
] as const;
export type CategoryIconId = (typeof categoryIconIds)[number];

/** Icons of a label (the badge next to a recipe); each maps to the lucide-react icon noted next to it */
export const labelIconIds = [
  "sparkles", // Sparkles
  "badge", // BadgeCheck
  "wrench", // Wrench
  "flag", // Flag
  "bookmark", // Bookmark
  "star", // Star
  "heart", // Heart
  "flame", // Flame
  "leaf", // Leaf
  "thumbsUp", // ThumbsUp
  "clock", // Clock
  "chef", // ChefHat
] as const;
export type LabelIconId = (typeof labelIconIds)[number];

/** Colours of a category and a label; the hex values live in the web app's global.css as `--tint-<id>` */
export const tintIds = [
  "breakfast",
  "sunflower",
  "apricot",
  "coral",
  "dinner",
  "rose",
  "dessert",
  "fuchsia",
  "lavender",
  "work",
  "indigo",
  "snack",
  "sky",
  "turquoise",
  "teal",
  "mint",
  "lunch",
  "lime",
] as const;
export type TintId = (typeof tintIds)[number];
