import type { DurationLanguage } from "./durationLanguage";
import { findDurations } from "./findDurations";
import { durationLanguages } from "./languages";

type Expected = [found: string, seconds: number, maxSeconds?: number];

/** What each text should yield: the words found (as written), their seconds, and the longer end of a range */
const cases: [text: string, expected: Expected[]][] = [
  // English: units, plurals and abbreviations
  ["Simmer for 15 minutes.", [["15 minutes", 900]]],
  ["Bake 1 minute", [["1 minute", 60]]],
  ["Rest 30 seconds", [["30 seconds", 30]]],
  ["Rest 1 second", [["1 second", 1]]],
  ["Cook 2 hours", [["2 hours", 7200]]],
  ["Cook 1 hour", [["1 hour", 3600]]],
  ["Fry 5 min", [["5 min", 300]]],
  ["Fry 5 mins", [["5 mins", 300]]],
  ["Fry 5 min. then stir", [["5 min.", 300]]],
  ["Fry 10min", [["10min", 600]]],
  ["Whisk 30 sec", [["30 sec", 30]]],
  ["Whisk 45 secs", [["45 secs", 45]]],
  ["Whisk 20 s", [["20 s", 20]]],
  ["Braise 3 hrs", [["3 hrs", 10800]]],
  ["Braise 1 hr", [["1 hr", 3600]]],
  ["Braise 2 h", [["2 h", 7200]]],
  ["Braise 2h", [["2h", 7200]]],
  ["SIMMER 15 MINUTES", [["15 MINUTES", 900]]],
  ["a 15-minute simmer", [["15-minute", 900]]],
  // English: number words, articles and halves
  ["Fry for one minute.", [["one minute", 60]]],
  ["Cook for twelve minutes", [["twelve minutes", 720]]],
  ["Cook for forty-five minutes", [["forty-five minutes", 2700]]],
  ["Let it rest for an hour.", [["an hour", 3600]]],
  ["Wait a minute", [["a minute", 60]]],
  ["Rest for half an hour", [["half an hour", 1800]]],
  ["Rest for a half hour", [["a half hour", 1800]]],
  ["Rest for half a minute", [["half a minute", 30]]],
  ["Rest for a quarter of an hour", [["a quarter of an hour", 900]]],
  ["Rest for three quarters of an hour", [["three quarters of an hour", 2700]]],
  ["Bake for an hour and a half", [["an hour and a half", 5400]]],
  ["Bake for one and a half hours", [["one and a half hours", 5400]]],
  ["Bake for 2 and a half hours", [["2 and a half hours", 9000]]],
  ["Cook 2 more minutes", [["2 more minutes", 120]]],
  // Fractions and decimals
  ["Bake ½ hour", [["½ hour", 1800]]],
  ["Bake 1½ hours", [["1½ hours", 5400]]],
  ["Bake 1 ½ hours", [["1 ½ hours", 5400]]],
  ["Bake 1/2 hour", [["1/2 hour", 1800]]],
  ["Bake 1 1/2 hours", [["1 1/2 hours", 5400]]],
  ["Bake 1.5 hours", [["1.5 hours", 5400]]],
  ["Bake 1,5 hours", [["1,5 hours", 5400]]],
  ["Bake ¾ hour", [["¾ hour", 2700]]],
  ["Bake 1-1/2 hours", [["1-1/2 hours", 5400]]],
  ["Bake 1-½ hours", [["1-½ hours", 5400]]],
  ["Bake 1 1\u20442 hours", [["1 1\u20442 hours", 5400]]],
  ["Bake for two-and-a-half hours", [["two-and-a-half hours", 9000]]],
  ["Bake for another half hour", [["half hour", 1800]]],
  ["a half-hour simmer", [["a half-hour", 1800]]],
  ["Bake for one and half hours", []],
  ["Bake the pizza half an hour, the pasta half hour", [["half an hour", 1800], ["half hour", 1800]]],
  ["Cook an hour and half the sauce", [["an hour", 3600]]],
  // Hours and minutes, or minutes and seconds, as on a clock
  ["Bake 1:30 hours", [["1:30 hours", 5400]]],
  ["Cook 2:30 minutes", [["2:30 minutes", 150]]],
  ["Cook 2:30 to 3:00 minutes", [["2:30 to 3:00 minutes", 150, 180]]],
  ["Cook 1:30 seconds", []],
  ["Mix 1:5 min", []],
  // Minutes without their unit after the hours
  ["Bake 1h30", [["1h30", 5400]]],
  ["Bake 1h30 or longer", [["1h30", 5400]]],
  ["Bake 1h30m", [["1h30m", 5400]]],
  ["Bake 1h 5m", [["1h 5m", 3900]]],
  ["Bake 10h30min", [["10h30min", 37800]]],
  ["Bake 10 h 30 min", [["10 h 30 min", 37800]]],
  ["Bake 2 h 30.", [["2 h 30", 9000]]],
  ["Bake 2 hours 30 until soft", [["2 hours 30", 9000]]],
  ["Bake 1h30-2h", [["1h30-2h", 5400, 7200]]],
  ["After 2 h 30 g butter", [["2 h", 7200]]],
  ["After 1 hour 12 muffins", [["1 hour", 3600]]],
  ["Bake 1 h 30-40 min", [["1 h", 3600], ["30-40 min", 1800, 2400]]],
  ["Bake 2 h 30% covered", [["2 h", 7200]]],
  // Thousands
  ["Blend 1,000 seconds", [["1,000 seconds", 1000]]],
  ["Blend 1,200 to 1,500 seconds", [["1,200 to 1,500 seconds", 1200, 1500]]],
  ["Bake 1.125 hours", [["1.125 hours", 4050]]],
  ["Bake 0.125 minutes", [["0.125 minutes", 8]]],
  // Ranges
  ["Bake 1-1/2 to 2 hours", [["1-1/2 to 2 hours", 5400, 7200]]],
  ["Bake 1/4-1/2 hour", [["1/4-1/2 hour", 900, 1800]]],
  ["Bake 1-1½ hours", [["1-1½ hours", 3600, 5400]]],
  ["Simmer for 10–15 minutes.", [["10–15 minutes", 600, 900]]],
  ["Simmer for 10-15 minutes.", [["10-15 minutes", 600, 900]]],
  ["Simmer for 10 - 15 min", [["10 - 15 min", 600, 900]]],
  ["Simmer for 10\u201415 min", [["10\u201415 min", 600, 900]]],
  ["Simmer for 10 to 15 minutes", [["10 to 15 minutes", 600, 900]]],
  ["Simmer for 2 or 3 minutes", [["2 or 3 minutes", 120, 180]]],
  ["Simmer for two to three minutes", [["two to three minutes", 120, 180]]],
  ["Simmer for between 10 and 15 minutes", [["between 10 and 15 minutes", 600, 900]]],
  ["Bake 1–1½ hours", [["1–1½ hours", 3600, 5400]]],
  ["Bake 45 minutes to 1 hour", [["45 minutes to 1 hour", 2700, 3600]]],
  ["Bake 1 hour or 2 hours", [["1 hour or 2 hours", 3600, 7200]]],
  // A range the wrong way round is no range
  ["Simmer for 15–10 minutes", [["10 minutes", 600]]],
  // Compounds
  ["Bake 1 h 30 min", [["1 h 30 min", 5400]]],
  ["Bake 1 hour 30 minutes", [["1 hour 30 minutes", 5400]]],
  ["Bake 1 hour and 20 minutes", [["1 hour and 20 minutes", 4800]]],
  // A comma ends a time, so the next one stays a timer of its own
  ["Bake 1 hour, 15 minutes", [["1 hour", 3600], ["15 minutes", 900]]],
  ["Bake for 1 hour, 10 minutes before the end add the cheese", [["1 hour", 3600], ["10 minutes", 600]]],
  ["Bake 1 hour; 15 minutes", [["1 hour", 3600], ["15 minutes", 900]]],
  ["Bake 2 minutes 30 seconds", [["2 minutes 30 seconds", 150]]],
  ["Bake 1h30min", [["1h30min", 5400]]],
  ["Bake 1 h 20 min 30 s", [["1 h 20 min 30 s", 4830]]],
  // Several in one step
  ["Bake 20 minutes, then rest 10 minutes", [["20 minutes", 1200], ["10 minutes", 600]]],
  ["Bake 20 minutes, 10 minutes", [["20 minutes", 1200], ["10 minutes", 600]]],
  ["Fry 1 minute, simmer 10–15 minutes and rest an hour", [["1 minute", 60], ["10–15 minutes", 600, 900], ["an hour", 3600]]],
  // Not a duration, or too vague
  ["Wait a few minutes", []],
  ["Cook for several minutes", []],
  ["Cook for minutes", []],
  ["Sear the minute steak", []],
  ["Sear 2 minute steaks", []],
  ["Use minute rice", []],
  ["Bake at 180 °C", []],
  ["Cut into 2 cm cubes", []],
  ["Add 2 eggs", []],
  ["Add it a second time", []],
  ["Music of the 1990s", []],
  ["Stir it, ah!", []],
  ["Add 2 tbsp of minced garlic", []],
  ["", []],

  // German: units, plurals and abbreviations
  ["15 Minuten köcheln lassen.", [["15 Minuten", 900]]],
  ["1 Minute rühren", [["1 Minute", 60]]],
  ["30 Sekunden mixen", [["30 Sekunden", 30]]],
  ["1 Sekunde", [["1 Sekunde", 1]]],
  ["2 Stunden schmoren", [["2 Stunden", 7200]]],
  ["1 Stunde ruhen lassen", [["1 Stunde", 3600]]],
  ["10 Min. backen", [["10 Min.", 600]]],
  ["10 Min backen", [["10 Min", 600]]],
  ["30 Sek. mixen", [["30 Sek.", 30]]],
  ["3 Std. schmoren", [["3 Std.", 10800]]],
  ["3 Std schmoren", [["3 Std", 10800]]],
  // German: number words, articles and halves
  ["Eine Minute rühren", [["Eine Minute", 60]]],
  ["Nach einer Stunde wenden", [["einer Stunde", 3600]]],
  ["Zwei Minuten braten", [["Zwei Minuten", 120]]],
  ["Zwölf Minuten kochen", [["Zwölf Minuten", 720]]],
  ["Eine halbe Stunde ruhen lassen", [["Eine halbe Stunde", 1800]]],
  ["Nach einer halben Stunde wenden", [["einer halben Stunde", 1800]]],
  ["Anderthalb Stunden schmoren", [["Anderthalb Stunden", 5400]]],
  ["Eineinhalb Stunden schmoren", [["Eineinhalb Stunden", 5400]]],
  ["Zweieinhalb Stunden schmoren", [["Zweieinhalb Stunden", 9000]]],
  ["Eine Viertelstunde ziehen lassen", [["Viertelstunde", 900]]],
  ["Eine Dreiviertelstunde backen", [["Dreiviertelstunde", 2700]]],
  ["Eine Dreiviertel Stunde backen", [["Eine Dreiviertel Stunde", 2700]]],
  ["5 weitere Minuten garen", [["5 weitere Minuten", 300]]],
  ["1,5 Stunden backen", [["1,5 Stunden", 5400]]],
  ["1½ Stunden backen", [["1½ Stunden", 5400]]],
  // German: ranges
  ["10–15 Minuten köcheln", [["10–15 Minuten", 600, 900]]],
  ["10 bis 15 Minuten köcheln", [["10 bis 15 Minuten", 600, 900]]],
  ["2 oder 3 Minuten braten", [["2 oder 3 Minuten", 120, 180]]],
  ["zwei bis drei Minuten braten", [["zwei bis drei Minuten", 120, 180]]],
  ["zwischen 10 und 15 Minuten", [["zwischen 10 und 15 Minuten", 600, 900]]],
  ["1 Stunde bis 1,5 Stunden", [["1 Stunde bis 1,5 Stunden", 3600, 5400]]],
  // German: compounds
  ["1 Stunde und 20 Minuten backen", [["1 Stunde und 20 Minuten", 4800]]],
  ["1 Std. 30 Min. backen", [["1 Std. 30 Min.", 5400]]],
  ["2 Minuten und 30 Sekunden", [["2 Minuten und 30 Sekunden", 150]]],
  ["1 Stunde backen, 10 Minuten vor Ende den Käse dazugeben", [["1 Stunde", 3600], ["10 Minuten", 600]]],
  ["1 Stunde, 10 Minuten vor Ende den Käse dazugeben", [["1 Stunde", 3600], ["10 Minuten", 600]]],
  ["1:30 Std. schmoren", [["1:30 Std.", 5400]]],
  ["2 Std 30 schmoren", [["2 Std 30", 9000]]],
  ["2 Std. 30, dann wenden", [["2 Std. 30", 9000]]],
  ["Nach 2 Std 30 g Butter zugeben", [["2 Std", 7200]]],
  ["1.000 Sekunden mixen", [["1.000 Sekunden", 1000]]],
  // German: several, vague and not durations
  ["20 Minuten backen, dann 10 Minuten ruhen lassen", [["20 Minuten", 1200], ["10 Minuten", 600]]],
  ["Einige Minuten ruhen lassen", []],
  ["Ein paar Minuten ruhen lassen", []],
  ["Wenige Minuten", []],
  ["Das Minutensteak braten", []],
  ["Bei 180 Grad backen", []],
  ["In 2 cm große Würfel schneiden", []],
  ["Minutenlang rühren", []],
];

const found = (text: string, languages?: DurationLanguage[]) =>
  findDurations(text, { languages }).map(({ start, end, seconds, maxSeconds }) => {
    const entry: Expected = [text.slice(start, end), seconds];
    if (maxSeconds !== undefined) entry.push(maxSeconds);
    return entry;
  });

describe("findDurations", () => {
  it.each(cases)("%s", (text, expected) => {
    expect(found(text)).toEqual(expected);
  });

  it("gives the offsets of each duration for underlining", () => {
    expect(findDurations("Fry 1 min, then 2 min")).toEqual([
      { seconds: 60, start: 4, end: 9 },
      { seconds: 120, start: 16, end: 21 },
    ]);
  });

  it("stays quick on a text that is nothing but durations", () => {
    const started = performance.now();
    // 100,000 durations: comparing each with every other one took 20 seconds
    expect(findDurations("1h".repeat(100_000))).toHaveLength(100_000);
    expect(findDurations("1 minute steak ".repeat(10_000))).toEqual([]);
    for (const text of ["1h30 ", "1-", "1:30", "2 h 30 ", "half-", "1 ", "and a half "]) findDurations(text.repeat(20_000));
    expect(performance.now() - started).toBeLessThan(5000);
  });

  it("finds a duration once when several languages read it alike", () => {
    expect(findDurations("10 min", { preferred: "de" })).toEqual([{ seconds: 600, start: 0, end: 6 }]);
  });

  it("looks only in the languages it is given", () => {
    expect(found("15 Minuten", durationLanguages.filter(({ code }) => code === "en"))).toEqual([]);
    expect(found("half an hour", durationLanguages.filter(({ code }) => code === "de"))).toEqual([]);
  });

  it("takes a new language from its description alone", () => {
    const nl: DurationLanguage = {
      code: "nl",
      units: { second: ["seconden", "seconde"], minute: ["minuten", "minuut"], hour: ["uren", "uur"] },
      abbreviations: { second: ["sec"], minute: ["min"], hour: ["u"] },
      numbers: { twee: 2, tien: 10 },
      articles: ["een"],
      articleUnits: ["minute", "hour"],
      fractions: [{ phrase: String.raw`een\s+half`, value: 0.5 }],
      andAHalf: [String.raw`en\s+een\s+half`],
      durationWords: { kwartier: 900 },
      fillers: [],
      rangeWords: ["tot"],
      between: [],
      compoundWords: ["en"],
      afterTime: [],
      notBefore: [],
    };
    expect(found("Kook tien tot 15 minuten, dan een kwartier rusten", [nl])).toEqual([["tien tot 15 minuten", 600, 900], ["kwartier", 900]]);
    expect(found("Bak een uur en een half", [nl])).toEqual([["een uur en een half", 5400]]);
  });
});
