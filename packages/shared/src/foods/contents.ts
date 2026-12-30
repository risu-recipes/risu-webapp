/** What EU law asks labels to name, without what comes from animals */
export const allergenContents = ["gluten", "nuts", "peanuts", "soy", "sesame", "celery", "mustard", "lupin", "sulphites"] as const;
export const animalContents = ["meat", "fish", "crustaceans", "molluscs", "milk", "egg", "honey", "otherAnimal"] as const;
/** In the order they are stored in */
export const foodContents = [...allergenContents, ...animalContents] as const;
export type FoodContent = (typeof foodContents)[number];

export const notPescetarian: readonly FoodContent[] = ["meat", "otherAnimal"];
export const notVegetarian: readonly FoodContent[] = [...notPescetarian, "fish", "crustaceans", "molluscs"];

/** Strictest first. What a diet leaves out, the ones before it leave out too */
const dietExclusions = { vegan: animalContents, vegetarian: notVegetarian, pescetarian: notPescetarian } satisfies Record<string, readonly FoodContent[]>;
export type Diet = keyof typeof dietExclusions;
export const diets = Object.keys(dietExclusions) as [Diet, ...Diet[]];

export const contentsLeftOutBy = (diet: Diet): readonly FoodContent[] => dietExclusions[diet];

/** The strictest diet the contents fit, and so every one after it; null when they fit none */
export function strictestDiet(contents: readonly FoodContent[]): Diet | null {
  return diets.find((diet) => !contentsLeftOutBy(diet).some((content) => contents.includes(content))) ?? null;
}

/** Each once, in the order of `foodContents` */
export const sortContents = (contents: readonly FoodContent[]): FoodContent[] => foodContents.filter((content) => contents.includes(content));
