/** Length of each unit in seconds */
export const durationUnits = { second: 1, minute: 60, hour: 3600 } as const;
export type DurationUnit = keyof typeof durationUnits;

/** Words are lower case, matching ignores case. Phrases are regex sources without capture groups. */
export interface DurationLanguage {
  /** BCP-47, as in a recipe's `language` */
  code: string;
  /** With plurals */
  units: Record<DurationUnit, string[]>;
  /** A dot may follow ("Min.") */
  abbreviations: Record<DurationUnit, string[]>;
  /** Number words ("two", "anderthalb") */
  numbers: Record<string, number>;
  /** A number word after these is only the end of a bigger number ("one hundred twenty") */
  notAfter: string[];
  /** Count as one ("an hour"); `articleUnits` limits units ("a second" is an ordinal) */
  articles: string[];
  articleUnits: DurationUnit[];
  /** Phrases before a unit that stand for a part of it ("half an" hour) */
  fractions: { phrase: string; value: number }[];
  /** Phrases that add a half ("one and a half hours", "an hour and a half") */
  andAHalf: string[];
  /** Whole durations ("Viertelstunde"), in seconds */
  durationWords: Record<string, number>;
  /** Ignored between number and unit ("2 more minutes") */
  fillers: string[];
  /** Words that join two numbers into a range ("10 to 15 minutes"); dashes work in every language */
  rangeWords: string[];
  /** Word pairs around a range ("between 10 and 15 minutes") */
  between: { before: string; and: string }[];
  /** Words that join a larger and a smaller unit ("1 hour and 20 minutes") */
  compoundWords: string[];
  /** May follow unitless minutes ("2 h 30 until soft"); else the number may count things ("2 h 30 eggs") */
  afterTime: string[];
  /** Words after a unit that make it no duration ("minute steak") */
  notBefore: string[];
}
