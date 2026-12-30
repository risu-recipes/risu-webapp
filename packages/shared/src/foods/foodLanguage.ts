import type { FoodContent } from "./contents";

/** To add one: the code here, a file like `en.ts`, a line in `languages.ts` */
export const foodLanguages = ["en", "de"] as const;
export type FoodLanguageCode = (typeof foodLanguages)[number];

export type ByFoodLanguage<T> = Partial<Record<FoodLanguageCode, T>>;

export const fallbackFoodLanguage: FoodLanguageCode = "en";

/** Words are lower case, accents dropped except umlauts (see `foldText`) */
export interface FoodLanguage {
  /** BCP-47, as in a recipe's `language`; also the key of food names */
  code: FoodLanguageCode;
  /** "chopped", "gehackt"; dropped before lookup */
  preparationWords: string[];
  /** "fresh", "large", "etwas"; dropped too */
  fillerWords: string[];
  /**
   * Words that make a different food ("ground", "dried", "smoked"). They are never left out, so "shredded
   * coconut" stays unlinked instead of matching fresh coconut.
   */
  keptWords: string[];
  /** Words after a food that name a part of it and change nothing ("cloves" of garlic) */
  tailWords: string[];
  /** "and", "und", "&": such a name links to nothing */
  joinWords: string[];
  /** "or", "oder": the first matching alternative links */
  alternativeWords: string[];
  /** "gouda light": dropped when the rest is a food */
  trailingFillerWords: string[];
  /** Between unit and food ("of", "von") */
  connectorWords: string[];
  /** What a word promises to leave out ("vegan", "glutenfrei"), several words with a space between them */
  freeFromWords: Record<string, readonly FoodContent[]>;
  /** Take a promise back: "not vegan" */
  negationWords: string[];
  /** Make a promise depend on something: "gluten-free, if needed" */
  conditionWords: string[];
  /** "without", "ohne": what follows is left out, up to one of the `withWords` */
  withoutWords: string[];
  /** "without egg with cheese" */
  withWords: string[];
  /** Stand after what they replace, also at the end of a word ("egg replacer", "Eiersatz") */
  substituteWords: string[];
  /** Start words for something without what the rest names ("Pflanzenmilch") */
  freeFromPrefixes: Record<string, readonly FoodContent[]>;
  /** What names contain that are no foods of the list: general words ("nut"), and names that sound like another food ("cocoa butter") */
  contentNames: { contains: readonly FoodContent[]; names: string[] }[];
  /** Words of this language that name a food in another one ("wild" garlic, German for venison) */
  falseFriends: string[];
  /** Whether a word can be made of two foods ("Walnussbrot") */
  hasCompounds: boolean;
  /** Whether nouns keep their capital inside a sentence ("Eier"); else food names start lower case there */
  hasCapitalNouns: boolean;
  /** Singular candidates, likeliest first, without the word itself */
  singulars: (word: string) => string[];
  /**
   * The form in which words before the last one are compared, so "rote" and "roten" match. Returns the word
   * unchanged in languages without inflection.
   */
  modifierStem: (word: string) => string;
}
