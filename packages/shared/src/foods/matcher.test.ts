import { describe, expect, it } from "vitest";
import { createFoodMatcher, lineClass } from "./matcher";
import { testAmbiguous, testFoods, testHints } from "./testFoods";

const matcher = createFoodMatcher(testFoods, testAmbiguous, testHints);

/** [ingredient name, recipe language, food id or null] */
const cases: [string, string, string | null][] = [
  // English: names, plurals and other spellings
  ["Onion", "en", "onion"],
  ["onions", "en", "onion"],
  ["⅜ onion", "en", "onion"],
  ["ONIONS", "en", "onion"],
  ["Red onion", "en", "red-onion"],
  ["red onions, finely chopped", "en", "red-onion"],
  ["2 red onions finely chopped", "en", "red-onion"],
  ["Red onions (about 300 g)", "en", "red-onion"],
  ["scallions", "en", "spring-onion"],
  ["green onions, sliced", "en", "spring-onion"],
  ["yellow onion", "en", "onion"],
  ["large onion", "en", "onion"],
  ["1 medium onion, diced", "en", "onion"],
  ["onion powder", "en", "onion-powder"],
  ["black onion seeds", "en", "nigella-seeds"],
  ["tomatoes", "en", "tomato"],
  ["ripe tomatoes, chopped", "en", "tomato"],
  ["crushed tomatoes", "en", "crushed-tomatoes"],
  ["potatoes", "en", "potato"],
  ["berries", "en", "berry"],
  ["Bay leaves", "en", "bay-leaf"],
  ["fresh basil", "en", "basil"],
  ["fresh basil leaves", "en", "basil"],
  ["eggs", "en", "egg"],
  ["2 eggs, beaten", "en", "egg"],
  ["all-purpose flour", "en", "flour"],
  ["All purpose flour", "en", "flour"],
  ["1 cup flour, sifted", "en", "flour"],
  ["coconut milk", "en", "coconut-milk"],
  ["1 can coconut milk", "en", "coconut-milk"],
  ["chicken thighs", "en", "chicken-thigh"],
  ["boneless chicken thighs", "en", "chicken-thigh"],
  ["chicken", "en", "chicken"],
  ["chicken broth", "en", "chicken-stock"],
  ["jalapeno", "en", "jalapeno"],
  ["Jalapeños", "en", "jalapeno"],
  ["creme fraiche", "en", "creme-fraiche"],
  ["cream of tartar", "en", "cream-of-tartar"],
  ["heavy cream", "en", "heavy-cream"],
  // Garlic cloves are garlic, cloves alone are the spice
  ["garlic cloves", "en", "garlic"],
  ["3 cloves garlic, minced", "en", "garlic"],
  ["2 cloves of garlic", "en", "garlic"],
  ["cloves", "en", "cloves"],
  ["a pinch of salt", "en", "salt"],
  ["salt", "en", "salt"],
  // The food is the last noun: careful rather than eager
  ["chicken stock", "en", "chicken-stock"],
  ["chicken stock cube", "en", null],
  ["onion soup", "en", null],
  ["apple pie", "en", null],
  ["salt and pepper", "en", null],
  ["salt & pepper", "en", null],
  ["salt or sugar", "en", "salt"],
  ["juice of 1 lemon", "en", null],
  ["zest of a lemon", "en", null],
  ["lemon juice", "en", null],
  // Ambiguous words link to nothing
  ["pepper", "en", null],
  ["Pepper, freshly ground", "en", null],
  ["cream", "en", null],
  ["black pepper", "en", "black-pepper"],
  ["freshly ground black pepper", "en", "black-pepper"],
  ["", "en", null],
  ["   ", "en", null],
  ["A splash of love", "en", null],

  // German: names, plurals, spellings and inflected adjectives
  ["Zwiebel", "de", "onion"],
  ["Zwiebeln", "de", "onion"],
  ["Rote Zwiebeln", "de", "red-onion"],
  ["2 rote Zwiebeln, gewürfelt", "de", "red-onion"],
  ["roten Zwiebeln", "de", "red-onion"],
  ["Rotzwiebel", "de", "red-onion"],
  ["Frühlingszwiebeln", "de", "spring-onion"],
  ["Frühlingszwiebel, in Ringe geschnitten", "de", "spring-onion"],
  ["Lauchzwiebeln", "de", "spring-onion"],
  ["Knoblauchzehen", "de", "garlic"],
  ["2 Knoblauchzehen, gepresst", "de", "garlic"],
  ["Knoblauch", "de", "garlic"],
  ["Tomaten", "de", "tomato"],
  ["gehackte Tomaten", "de", "crushed-tomatoes"],
  ["Paradeiser", "de", "tomato"],
  ["Kartoffeln", "de", "potato"],
  ["Erdäpfel", "de", "potato"],
  ["Äpfel", "de", "apple"],
  ["Eier", "de", "egg"],
  ["frische Eier", "de", "egg"],
  ["Nüsse", "de", "nut"],
  ["Weizenmehl", "de", "flour"],
  ["Kokosmilch", "de", "coconut-milk"],
  ["1 Dose Kokosmilch", "de", "coconut-milk"],
  ["Hähnchenschenkel", "de", "chicken-thigh"],
  ["Hühnerbrühe", "de", "chicken-stock"],
  ["eine Prise Salz", "de", "salt"],
  ["Salz", "de", "salt"],
  ["Schwarzer Pfeffer", "de", "black-pepper"],
  ["schwarzen Pfeffer", "de", "black-pepper"],
  ["Lorbeerblätter", "de", "bay-leaf"],
  ["Pfeffer", "de", null],
  ["Paprika", "de", null],
  ["Salz und Pfeffer", "de", null],
  ["Saft von 1 Zitrone", "de", null],
  ["Zwiebelsuppe", "de", null],
  ["Sahne", "de", "heavy-cream"],

  // "Fresh" and "frisch" can be part of a name: the whole phrase is tried before the word is left out
  ["Fresh pasta", "en", "fresh-pasta"],
  ["200 g fresh pasta", "en", "fresh-pasta"],
  ["fresh tuna", "en", "tuna-steak"],
  ["fresh tuna, cubed", "en", "tuna-steak"],
  ["canned tuna", "en", "tuna"],
  ["tuna", "en", "tuna"],
  ["Frischnudeln", "de", "fresh-pasta"],
  ["frische Pasta", "de", "fresh-pasta"],
  ["500 g frischer Thunfisch", "de", "tuna-steak"],
  ["frischen Thunfisch", "de", "tuna-steak"],
  ["Thunfisch aus der Dose", "de", "tuna"],
  ["fresh parsley", "en", "parsley"],
  ["frische Petersilie", "de", "parsley"],
  ["Nudeln", "de", "pasta"],

  // Words that make a different food are never left out: no match beats the wrong one
  ["crushed red pepper", "en", "chili-flakes"],
  ["1 tsp crushed red pepper", "en", "chili-flakes"],
  ["red pepper", "en", "red-bell-pepper"],
  ["shredded coconut", "en", null],
  ["coconut", "en", "coconut"],
  ["ground cumin", "en", "cumin"],
  ["2 tsp ground cumin", "en", "cumin"],
  ["ground paprika", "en", "paprika"],
  ["smoked paprika", "en", "smoked-paprika"],
  ["smoked salmon", "en", null],
  ["dried thyme", "en", null],
  ["frozen coconut", "en", null],
  ["gemahlener Kreuzkümmel", "de", "cumin"],
  ["Kreuzkümmel gemahlen", "de", "cumin"],
  ["Kreuzkümmel, gemahlen", "de", "cumin"],
  ["geräuchertes Paprikapulver", "de", "smoked-paprika"],
  ["geräucherter Lachs", "de", null],
  ["getrockneter Thymian", "de", null],
  ["Thymian getrocknet", "de", null],
  ["geraspelte Kokosnuss", "de", null],

  // A count unit before a food is a unit: "3 cloves garlic" is garlic, not the spice
  ["3 cloves garlic", "en", "garlic"],
  ["3 cloves of garlic", "en", "garlic"],
  ["2 cloves garlic, minced", "en", "garlic"],
  ["1 clove garlic", "en", "garlic"],
  ["garlic cloves", "en", "garlic"],
  ["4 cloves", "en", "cloves"],
  ["whole cloves", "en", "cloves"],
  ["2 Zehen Knoblauch", "de", "garlic"],
  ["Knoblauchzehen", "de", "garlic"],
  ["1 Bund Petersilie", "de", "parsley"],
  ["a bunch of parsley", "en", "parsley"],
  ["2 sprigs thyme", "en", "thyme"],
  ["3 Zweige Thymian", "de", "thyme"],
  ["1 can tuna", "en", "tuna"],
  ["1 Dose Thunfisch", "de", "tuna"],
  ["2 slices salmon", "en", "salmon"],
  ["2 Scheiben Lachs", "de", "salmon"],

  // An ambiguous word never links on its own, but a longer name that contains it does
  ["pepper", "en", null],
  ["freshly ground pepper", "en", null],
  ["black pepper", "en", "black-pepper"],
  ["sour cream", "en", "sour-cream"],
  ["cream", "en", null],
  ["Paprikapulver", "de", "paprika"],
  ["Paprika edelsüß", "de", "paprika"],
  ["rote Paprika", "de", "red-bell-pepper"],
  ["saure Sahne", "de", "sour-cream"],

  // The other language when the recipe's own does not know the name
  ["Zwiebeln", "en", "onion"],
  ["onions", "de", "onion"],
  ["Frühlingszwiebeln", "en", "spring-onion"],
  ["Zwiebeln", "fr", "onion"],
  ["onions", "pt-BR", "onion"],
  ["onions", undefined as unknown as string, "onion"],
];

describe("matching ingredient names to foods", () => {
  it.each(cases)("%j (%s) is %s", (name, language, expected) => {
    expect(matcher.match(name, language)?.foodId ?? null).toBe(expected);
  });

  it("tells which name or spelling matched", () => {
    expect(matcher.match("scallions", "en")).toEqual({ foodId: "spring-onion", spelling: "scallion", language: "en" });
    expect(matcher.match("Frühlingszwiebeln", "de")).toEqual({ foodId: "spring-onion", spelling: "Frühlingszwiebeln", language: "de" });
  });

  it("keeps an ambiguous word unlinked even when the other language knows it", () => {
    const withGermanPepper = createFoodMatcher([...testFoods, { id: "pepper-de", names: { en: { name: "Peppercorn", plural: "Peppercorns", spellings: [] }, de: { name: "Pepper", plural: "Pepper", spellings: [] } } }], testAmbiguous);
    expect(withGermanPepper.match("pepper", "en")).toBeNull();
  });

  it("remembers a name apart for each language and way of measuring it", () => {
    const pepper = () => [matcher.match("pepper", "en", { amount: 1, unit: "tsp" })?.foodId, matcher.match("pepper", "en", { amount: 2 })?.foodId, matcher.match("pepper", "en")?.foodId, matcher.match("Onions", "de")?.language];
    const first = pepper();
    expect(new Set(first).size).toBe(4);
    expect(pepper()).toEqual(first);
  });

  it("works without any foods", () => {
    expect(createFoodMatcher([]).match("onion", "en")).toBeNull();
  });
});

/** Names as recipes write them: alternatives, slashes, parentheses, commas, hyphens and missing spaces */
const writtenCases: [string, string, string | null][] = [
  // Alternatives: the first one that is a food
  ["peanuts or walnuts", "en", "peanut"],
  ["butter or good olive oil", "en", "butter"],
  ["Pinienkerne oder Mandelstifte", "de", "pine-nuts"],
  ["Butter bzw. Olivenöl", "de", "butter"],
  ["peruvian cheese or goat cheese", "en", "goat-cheese"],
  ["small red onion or half a big red onion", "en", "red-onion"],
  ["unicorn dust or maple syrup", "en", "maple-syrup"],
  // Slashes: only when all the parts that are foods are the same food
  ["marraqueta/bread", "en", "bread"],
  ["lomo / sirloin-steak", "en", "sirloin-steak"],
  ["sausages / hotdogs", "en", "sausage"],
  ["salt/pepper", "en", null],
  ["salt/pepper/paprika/chilli", "en", null],
  ["salt / black pepper", "en", null],
  // "And" names two foods
  ["cinnamon & sugar", "en", null],
  ["butter and maple syrup", "en", null],
  ["Butter und Ahornsirup", "de", null],
  // Parentheses are left out
  ["zigeunersauce (paprika sauce nach ungarischer art)", "de", "zigeunersauce"],
  ["active malt (or honey)", "en", "active-malt"],
  // Commas: the whole name when the part before the first comma is nothing
  ["boneless, skinless chicken breast", "en", "chicken-breast"],
  ["chicken breast, boneless, skinless", "en", "chicken-breast"],
  ["boneless, skinless", "en", null],
  // Hyphens are spaces; a name typed without spaces counts as a whole only
  ["sirloin-steak", "en", "sirloin-steak"],
  ["coconutmilk", "en", "coconut-milk"],
  ["salmonfilet", "en", "salmon-fillet"],
  ["salmonfilets", "en", "salmon-fillet"],
  ["coconutmilkpowder", "en", null],
  ["redonionsoup", "en", null],
  // Sizes and amounts
  ["thumb of ginger", "en", "ginger"],
  ["a thumb ginger", "en", "ginger"],
  ["a piece of ginger", "en", "ginger"],
  ["1 large onion", "en", "onion"],
  ["half a lemon", "en", "lemon"],
  ["whole chicken", "en", "chicken"],
  ["1 kleine Zwiebel", "de", "onion"],
  ["2 große Zwiebeln", "de", "onion"],
  ["1 mittelgroße Zwiebel", "de", "onion"],
  ["eine halbe Zitrone", "de", "lemon"],
  ["ein Stück Ingwer", "de", "ginger"],
  // A trailing "light" when the rest is a food
  ["gouda light", "en", "gouda"],
  ["Gouda fettarm", "de", "gouda"],
  ["light", "en", null],
];

describe("names as recipes write them", () => {
  it.each(writtenCases)("%j (%s) is %s", (name, language, expected) => {
    expect(matcher.match(name, language)?.foodId ?? null).toBe(expected);
  });
});

/** [ingredient name, recipe language, amount, unit, food id or null] */
const hintCases: [string, string, number | undefined, string | undefined, string | null][] = [
  ["pepper", "en", undefined, undefined, "black-pepper"],
  ["pepper", "en", 1, "pinch", "black-pepper"],
  ["pepper", "en", 0.5, "tsp", "black-pepper"],
  ["peppers", "en", 2, undefined, "bell-pepper"],
  ["pepper", "en", 1, "piece", "bell-pepper"],
  ["pepper", "en", 100, "g", null],
  ["2 peppers", "en", undefined, undefined, "bell-pepper"],
  ["Paprika", "de", 2, "TL", "paprika"],
  ["2 TL Paprika", "de", undefined, undefined, "paprika"],
  ["Paprika", "de", 2, undefined, "bell-pepper"],
  ["Paprika", "de", 2, "Stück", "bell-pepper"],
  ["Paprika", "de", 1, "Prise", "paprika"],
  ["Koriander", "de", 1, "Bund", "cilantro"],
  ["Koriander", "de", 1, "TL", "ground-coriander"],
  ["coriander", "en", 1, "handful", "cilantro"],
  ["coriander", "en", 3, undefined, null],
  ["salt/pepper", "en", undefined, undefined, null],
  ["cream", "en", 1, "tsp", null],
];

describe("ambiguous words with hints", () => {
  it.each(hintCases)("%j (%s, %s %s) is %s", (name, language, amount, unit, expected) => {
    expect(matcher.match(name, language, { amount, unit })?.foodId ?? null).toBe(expected);
  });

  it("names the hinted word as the spelling", () => {
    expect(matcher.match("pepper", "en", {})).toEqual({ foodId: "black-pepper", spelling: "pepper", language: "en" });
  });

  it("leaves ambiguous words unlinked without a line", () => {
    expect(matcher.match("pepper", "en")).toBeNull();
    expect(matcher.match("Paprika", "de")).toBeNull();
  });
});

describe("how a line is measured", () => {
  it.each([
    ["salt", undefined, undefined, "spice"],
    ["salt", 0, undefined, "spice"],
    ["salt", 1, "tbsp", "spice"],
    ["salt", 1, "Messerspitze", "spice"],
    ["parsley", 1, "bunch", "fresh"],
    ["thyme", 2, "sprigs", "fresh"],
    ["egg", 2, undefined, "count"],
    ["egg", 2, "pieces", "count"],
    ["2 eggs", undefined, undefined, "count"],
    ["1 Bund Petersilie", undefined, undefined, "fresh"],
    ["Prise Salz", undefined, undefined, "spice"],
    ["flour", 200, "g", undefined],
  ] as const)("%j with %s %s is %s", (name, amount, unit, expected) => {
    expect(lineClass(name, { amount, unit })).toBe(expected);
  });

  it("is unknown without a line", () => {
    expect(lineClass("2 peppers", undefined)).toBeUndefined();
  });
});

describe("whether a name mentions a food", () => {
  it.each([
    ["Red onion, chopped", "red-onion", true],
    ["Red onion", "onion", true],
    ["Rote Zwiebeln", "red-onion", true],
    ["2 onions from the garden", "onion", true],
    ["Shallot", "onion", false],
    ["", "onion", false],
    ["pepper", "black-pepper", false],
  ])("%j mentions %s: %s", (name, foodId, expected) => {
    expect(matcher.mentions(name, foodId)).toBe(expected);
  });
});
