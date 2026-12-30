import type { FoodLanguage } from "./foodLanguage";
import { animalContents, notVegetarian } from "./contents";

/** Umlaut plurals (Äpfel, Nüsse) revert for the singular */
const withoutUmlaut = (word: string) => word.replace(/ä(?=[^äöü]*$)/, "a").replace(/ö(?=[^äöü]*$)/, "o").replace(/ü(?=[^äöü]*$)/, "u");

/** "Zwiebeln" -> Zwiebel, "Tomaten" -> Tomate, "Eier" -> Ei, "Äpfel" -> Apfel, "Nüsse" -> Nuss, "Chilis" -> Chili */
function singulars(word: string): string[] {
  const forms: string[] = [];
  if (word.length < 3) return forms;
  for (const ending of ["en", "n", "e", "er", "s"]) {
    if (word.endsWith(ending) && word.length - ending.length >= 2) forms.push(word.slice(0, -ending.length));
  }
  if (word.endsWith("sse")) forms.push(`${word.slice(0, -3)}ss`);
  const plain = withoutUmlaut(word);
  if (plain !== word) forms.push(plain, ...forms.map(withoutUmlaut));
  return [...new Set(forms)];
}

/** "roten", "rotes" -> rot; short words stay */
function modifierStem(word: string): string {
  const match = /^(.{3,}?)(?:em|en|er|es|e)$/.exec(word);
  return match ? match[1] : word;
}

export const de: FoodLanguage = {
  code: "de",
  preparationWords: [
    "gehackt",
    "fein",
    "grob",
    "gewürfelt",
    "geschnitten",
    "gerieben",
    "geschält",
    "ungeschält",
    "zerdrückt",
    "gepresst",
    "halbiert",
    "geviertelt",
    "gehobelt",
    "püriert",
    "zerlassen",
    "geschmolzen",
    "weich",
    "geschlagen",
    "gesiebt",
    "entkernt",
    "abgetropft",
    "gewaschen",
    "geputzt",
    "gekocht",
    "gebraten",
    "geröstet",
    "gedünstet",
    "zerkleinert",
    "gezupft",
    "kalt",
    "warm",
    "lauwarm",
    "zimmerwarm",
    "in",
    "würfel",
    "scheiben",
    "streifen",
    "ringe",
    "stücke",
    "stücken",
    "zum",
    "bestreuen",
    "garnieren",
    "servieren",
    "nach",
    "belieben",
    "geschmack",
    "evtl",
    "eventuell",
    "optional",
    "ca",
    "circa",
    "etwa",
    "zusätzlich",
    "dünn",
    "dick",
  ],
  fillerWords: ["frisch", "groß", "gross", "klein", "mittelgroß", "mittelgross", "halb", "stück", "reif", "bio", "etwas", "einig", "wenig", "ein", "eine", "einen", "der", "die", "das", "ganz"],
  keptWords: ["gemahlen", "getrocknet", "geräuchert", "zerstoßen", "geraspelt", "tiefgekühlt"],
  tailWords: ["zehe", "zehen", "blatt", "blätter", "zweig", "zweige", "stange", "stangen", "knolle", "knollen", "stiel", "stiele"],
  joinWords: ["und", "&"],
  alternativeWords: ["oder", "bzw", "beziehungsweise"],
  trailingFillerWords: ["light", "fettarm"],
  connectorWords: ["von", "vom"],
  freeFromWords: {
    vegan: animalContents,
    pflanzlich: animalContents,
    vegetarisch: notVegetarian,
    veggie: notVegetarian,
    fleischlos: notVegetarian,
    glutenfrei: ["gluten"],
    milchfrei: ["milk"],
    eifrei: ["egg"],
    nussfrei: ["nuts", "peanuts"],
    sojafrei: ["soy"],
  },
  withoutWords: ["ohne"],
  falseFriends: ["rinde", "rinden"],
  hasCompounds: true,
  hasCapitalNouns: true,
  singulars,
  modifierStem,
};
