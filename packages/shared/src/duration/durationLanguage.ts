/** The units a duration can be written in, with their length in seconds */
export const durationUnits = { second: 1, minute: 60, hour: 3600 } as const;
export type DurationUnit = keyof typeof durationUnits;

/**
 * How one language writes a duration. All words are lower case; matching ignores case. Phrases are regular expression
 * sources (no groups that capture), so they can allow for inflection ("halbe[nr]?").
 */
export interface DurationLanguage {
  /** BCP-47 code, as in a recipe's `language` */
  code: string;
  /** Unit words by unit, with their plurals */
  units: Record<DurationUnit, string[]>;
  /** Short forms by unit; a dot may follow them ("Min.") */
  abbreviations: Record<DurationUnit, string[]>;
  /** Words that stand for a number before a unit ("two", "anderthalb") */
  numbers: Record<string, number>;
  /** Articles that count as one ("an hour"); `articleUnits` limits the units they go with ("a second" is an ordinal) */
  articles: string[];
  articleUnits: DurationUnit[];
  /** Phrases before a unit that stand for a part of it ("half an" hour) */
  fractions: { phrase: string; value: number }[];
  /** A phrase after a number or a unit that adds a half ("one and a half hours", "an hour and a half") */
  andAHalf: string[];
  /** Single words that are a whole duration ("Viertelstunde"), in seconds */
  durationWords: Record<string, number>;
  /** Words between the number and the unit that change nothing ("2 more minutes") */
  fillers: string[];
  /** Words that join two numbers into a range ("10 to 15 minutes"); dashes work in every language */
  rangeWords: string[];
  /** Word pairs around a range ("between 10 and 15 minutes") */
  between: { before: string; and: string }[];
  /** Words that join a larger and a smaller unit into one duration ("1 hour and 20 minutes") */
  compoundWords: string[];
  /** Words that may follow minutes without a unit ("2 h 30 until soft"); before others the number may count things ("2 h 30 eggs") */
  afterTime: string[];
  /** Words after a unit that make it no duration ("minute steak") */
  notBefore: string[];
}
