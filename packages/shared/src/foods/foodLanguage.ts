import type { FoodLanguageCode } from "./foodData";

/**
 * How one language writes ingredient names, for matching them to foods. All words are lower case, without
 * accents except German umlauts (see `foldText`); matching ignores case.
 */
export interface FoodLanguage {
  /** BCP-47 code, as in a recipe's `language`, and the key of the food's names */
  code: FoodLanguageCode;
  /** How something is prepared ("chopped", "gehackt"); left out of the name before it is looked up */
  preparationWords: string[];
  /** Words that only say which one or how much ("fresh", "large", "etwas"); left out as well */
  fillerWords: string[];
  /**
   * Words that make a different food ("ground", "dried", "smoked", "crushed red pepper" is not red pepper): never left
   * out, and a name is not matched without them, so "shredded coconut" stays unlinked rather than meet fresh coconut
   */
  keptWords: string[];
  /** Words after a food that name a part of it and change nothing ("cloves" of garlic, "leaves" of basil) */
  tailWords: string[];
  /** Words that join two foods ("and", "und", "&"): such a name links to nothing */
  joinWords: string[];
  /** Words between alternatives ("or", "oder", "bzw."): the first alternative that matches links */
  alternativeWords: string[];
  /** Words after a food that only say it is a lighter kind ("gouda light"): left out when the rest is a food */
  trailingFillerWords: string[];
  /** Words between a unit and the food ("of", "von") */
  connectorWords: string[];
  /** Forms a word may have in the singular, most likely first (without the word itself) */
  singulars: (word: string) => string[];
  /**
   * The form a word before the last one is compared in, so inflected adjectives meet ("rote", "roten" and "roter"
   * are all "rot"). Leaves the word as it is in languages that do not inflect them.
   */
  modifierStem: (word: string) => string;
}
