import type { FoodHints } from "./foodData";
import type { MatchableFood } from "./matcher";

type Names = [name: string, plural: string, spellings?: string[]];

const food = (id: string, en: Names, de: Names): MatchableFood => ({
  id,
  names: {
    en: { name: en[0], plural: en[1], spellings: en[2] ?? [] },
    de: { name: de[0], plural: de[1], spellings: de[2] ?? [] },
  },
});

/** A small food list for tests of the matcher, the search and the link rules */
export const testFoods: MatchableFood[] = [
  food("onion", ["Onion", "Onions", ["yellow onion"]], ["Zwiebel", "Zwiebeln"]),
  food("red-onion", ["Red onion", "Red onions", ["purple onion"]], ["Rote Zwiebel", "Rote Zwiebeln", ["Rotzwiebel"]]),
  food("spring-onion", ["Spring onion", "Spring onions", ["scallion", "green onion"]], ["Frühlingszwiebel", "Frühlingszwiebeln", ["Lauchzwiebel"]]),
  food("onion-powder", ["Onion powder", "Onion powder"], ["Zwiebelpulver", "Zwiebelpulver"]),
  food("nigella-seeds", ["Nigella seeds", "Nigella seeds", ["black onion seeds"]], ["Schwarzkümmel", "Schwarzkümmel"]),
  food("garlic", ["Garlic", "Garlic"], ["Knoblauch", "Knoblauch", ["Knoblauchzehe"]]),
  food("cloves", ["Cloves", "Cloves"], ["Gewürznelken", "Gewürznelken", ["Nelken"]]),
  food("bay-leaf", ["Bay leaf", "Bay leaves"], ["Lorbeerblatt", "Lorbeerblätter"]),
  food("flour", ["Flour", "Flour", ["plain flour", "all-purpose flour"]], ["Mehl", "Mehl", ["Weizenmehl"]]),
  food("coconut-milk", ["Coconut milk", "Coconut milk"], ["Kokosmilch", "Kokosmilch"]),
  food("milk", ["Milk", "Milk"], ["Milch", "Milch"]),
  food("chicken", ["Chicken", "Chicken"], ["Hähnchen", "Hähnchen", ["Huhn", "Hühnchen"]]),
  food("chicken-thigh", ["Chicken thigh", "Chicken thighs"], ["Hähnchenschenkel", "Hähnchenschenkel"]),
  food("chicken-stock", ["Chicken stock", "Chicken stock", ["chicken broth"]], ["Hühnerbrühe", "Hühnerbrühe"]),
  food("black-pepper", ["Black pepper", "Black pepper", ["ground black pepper"]], ["Schwarzer Pfeffer", "Schwarzer Pfeffer"]),
  food("salt", ["Salt", "Salt"], ["Salz", "Salz"]),
  food("egg", ["Egg", "Eggs"], ["Ei", "Eier"]),
  food("tomato", ["Tomato", "Tomatoes"], ["Tomate", "Tomaten", ["Paradeiser"]]),
  food("crushed-tomatoes", ["Crushed tomatoes", "Crushed tomatoes"], ["Gehackte Tomaten", "Gehackte Tomaten"]),
  food("potato", ["Potato", "Potatoes"], ["Kartoffel", "Kartoffeln", ["Erdapfel"]]),
  food("apple", ["Apple", "Apples"], ["Apfel", "Äpfel"]),
  food("cream-of-tartar", ["Cream of tartar", "Cream of tartar"], ["Weinstein", "Weinstein"]),
  food("lemon", ["Lemon", "Lemons"], ["Zitrone", "Zitronen"]),
  food("jalapeno", ["Jalapeño", "Jalapeños"], ["Jalapeño", "Jalapeños"]),
  food("creme-fraiche", ["Crème fraîche", "Crème fraîche"], ["Crème fraîche", "Crème fraîche"]),
  food("berry", ["Berry", "Berries"], ["Beere", "Beeren"]),
  food("basil", ["Basil", "Basil"], ["Basilikum", "Basilikum"]),
  food("heavy-cream", ["Heavy cream", "Heavy cream", ["double cream"]], ["Schlagsahne", "Schlagsahne", ["Sahne"]]),
  food("nut", ["Nut", "Nuts"], ["Nuss", "Nüsse"]),
  food("tuna", ["Tuna", "Tuna", ["canned tuna", "tinned tuna"]], ["Thunfisch", "Thunfisch", ["Thunfisch aus der Dose"]]),
  food("tuna-steak", ["Tuna steak", "Tuna steaks", ["fresh tuna"]], ["Thunfischsteak", "Thunfischsteaks", ["frischer Thunfisch"]]),
  food("fresh-pasta", ["Fresh pasta", "Fresh pasta"], ["Frischnudeln", "Frischnudeln", ["frische Pasta"]]),
  food("pasta", ["Pasta", "Pasta"], ["Nudeln", "Nudeln"]),
  food("red-bell-pepper", ["Red bell pepper", "Red bell peppers", ["red pepper"]], ["Rote Paprika", "Rote Paprika", ["rote Paprikaschote"]]),
  food("chili-flakes", ["Chili flakes", "Chili flakes", ["crushed red pepper"]], ["Chiliflocken", "Chiliflocken"]),
  food("paprika", ["Paprika", "Paprika", ["ground paprika"]], ["Paprikapulver", "Paprikapulver", ["Paprika edelsüß"]]),
  food("smoked-paprika", ["Smoked paprika", "Smoked paprika"], ["Geräuchertes Paprikapulver", "Geräuchertes Paprikapulver"]),
  food("coconut", ["Coconut", "Coconuts", ["fresh coconut"]], ["Kokosnuss", "Kokosnüsse"]),
  food("cumin", ["Cumin", "Cumin", ["ground cumin"]], ["Kreuzkümmel", "Kreuzkümmel", ["gemahlener Kreuzkümmel", "Kreuzkümmel gemahlen"]]),
  food("thyme", ["Thyme", "Thyme"], ["Thymian", "Thymian"]),
  food("salmon", ["Salmon", "Salmon"], ["Lachs", "Lachs"]),
  food("sour-cream", ["Sour cream", "Sour cream"], ["Saure Sahne", "Saure Sahne"]),
  food("parsley", ["Parsley", "Parsley"], ["Petersilie", "Petersilie"]),
  food("bell-pepper", ["Bell pepper", "Bell peppers"], ["Paprikaschote", "Paprikaschoten"]),
  food("cilantro", ["Cilantro", "Cilantro", ["fresh coriander"]], ["Koriandergrün", "Koriandergrün"]),
  food("ground-coriander", ["Ground coriander", "Ground coriander"], ["Gemahlener Koriander", "Gemahlener Koriander"]),
  food("sirloin-steak", ["Sirloin steak", "Sirloin steaks"], ["Rumpsteak", "Rumpsteaks"]),
  food("bread", ["Bread", "Breads"], ["Brot", "Brote"]),
  food("sausage", ["Sausage", "Sausages", ["hot dog"]], ["Wurst", "Würste", ["Würstchen"]]),
  food("cheese", ["Cheese", "Cheeses"], ["Käse", "Käse"]),
  food("goat-cheese", ["Goat cheese", "Goat cheeses"], ["Ziegenkäse", "Ziegenkäse"]),
  food("gouda", ["Gouda", "Gouda"], ["Gouda", "Gouda"]),
  food("peanut", ["Peanut", "Peanuts"], ["Erdnuss", "Erdnüsse"]),
  food("walnut", ["Walnut", "Walnuts"], ["Walnuss", "Walnüsse"]),
  food("butter", ["Butter", "Butter"], ["Butter", "Butter"]),
  food("olive-oil", ["Olive oil", "Olive oil"], ["Olivenöl", "Olivenöl"]),
  food("pine-nuts", ["Pine nuts", "Pine nuts"], ["Pinienkerne", "Pinienkerne"]),
  food("almond", ["Almond", "Almonds", ["slivered almonds"]], ["Mandel", "Mandeln", ["Mandelstifte"]]),
  food("chicken-breast", ["Chicken breast", "Chicken breasts"], ["Hähnchenbrust", "Hähnchenbrüste"]),
  food("ginger", ["Ginger", "Ginger"], ["Ingwer", "Ingwer"]),
  food("zigeunersauce", ["Zigeuner sauce", "Zigeuner sauce", ["zigeunersauce"]], ["Zigeunersauce", "Zigeunersauce"]),
  food("active-malt", ["Active malt", "Active malt"], ["Aktivmalz", "Aktivmalz"]),
  food("maple-syrup", ["Maple syrup", "Maple syrup"], ["Ahornsirup", "Ahornsirup"]),
  food("salmon-fillet", ["Salmon fillet", "Salmon fillets", ["salmon filet"]], ["Lachsfilet", "Lachsfilets"]),
];

export const testAmbiguous = { en: ["pepper", "cream", "coriander"], de: ["Pfeffer", "Paprika", "Koriander"] };

/** What the ambiguous test words mean by how they are measured */
export const testHints: FoodHints = {
  en: { pepper: { spice: "black-pepper", count: "bell-pepper" }, coriander: { spice: "ground-coriander", fresh: "cilantro" } },
  de: { Paprika: { spice: "paprika", count: "bell-pepper" }, Koriander: { spice: "ground-coriander", fresh: "cilantro" } },
};
