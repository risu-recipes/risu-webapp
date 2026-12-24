/** "What can I cook?" (`/what-can-i-cook`): recipes for the foods at home, or like ones you know */
const find = {
  /** The page, and the chip on the recipe list that opens it */
  title: "What can I cook?",
  start: {
    label: "Start from",
    foods: "With what I have",
    recipes: "Something like…",
  },
  /** The sheet behind the ⋯ at the top */
  menu: {
    label: "More options",
    /** The switch that counts the public recipes too, off when the page is opened from the recipe list */
    everyone: "Include recipes from Discover",
    everyoneText: "Public recipes of other people",
    /** Takes back everything picked in the open tab */
    clear: "Clear selection",
    cleared: "Selection cleared",
  },
  /** Tapping the foods at home */
  have: {
    search: "Search ingredients",
    /** Names the list of foods found while typing, for screen readers */
    suggestions: "Foods",
    groups: {
      vegetables: "Fruit and vegetables",
      protein: "Eggs, meat and fish",
      dairy: "Dairy",
      cupboard: "Cupboard",
    },
    none: "Tap what is in your fridge and cupboard.",
    picked: "<strong>{{count}} picked.</strong>",
    pickOne: "Pick an ingredient",
    /** While the first count loads */
    show: "Show recipes",
    showCount_one: "Show {{count}} recipe",
    showCount_other: "Show {{count}} recipes",
    /** None of the own and household recipes match, but these public ones do; on a button that fits a small phone */
    showEveryone_one: "Show {{count}} recipe from everyone",
    showEveryone_other: "Show {{count}} recipes from everyone",
    /** No recipe comes close enough to be a match, but these use some of the foods */
    showClosest_one: "Show the closest recipe",
    showClosest_other: "Show the {{count}} closest recipes",
    /** Not a single recipe uses any of the foods */
    nothing: "No recipes yet, add more",
    noSuggestions: "There are no recipes with ingredients yet. Search for what you have.",
    foodsFailed: "The ingredients could not be loaded.",
    suggestionsFailed: "The ingredients to tap could not be loaded. You can still search for them.",
    emptyTitle: "No recipes for these ingredients",
    emptyText: "Pick a few more ingredients.",
  },
  /** Tapping recipes you like */
  like: {
    search: "Search your recipes",
    heading: "Pick one or more you like",
    none: "Tap a recipe to find more like it.",
    picked: "<strong>{{count}} picked.</strong> Matched by ingredients, style and time.",
    pickOne: "Pick a recipe",
    show: "Show similar recipes",
    showCount_one: "Show {{count}} similar recipe",
    showCount_other: "Show {{count}} similar recipes",
    showEveryone_one: "Show {{count}} similar from everyone",
    showEveryone_other: "Show {{count}} similar from everyone",
    nothing: "Nothing similar yet",
    noneFound: "No recipes match \"{{search}}\".",
    noRecipes: "You have no recipes yet. Once you add or save some, you can find more like them here.",
    libraryFailed: "Your recipes could not be loaded.",
    emptyTitle: "Nothing similar",
    emptyText: "Pick other recipes.",
  },
  /** Tapping one more than can be picked */
  limit: {
    foods: "You can pick up to {{max}} ingredients.",
    recipes: "You can pick up to {{max}} recipes.",
  },
  results: {
    /** For screen readers, when the recipes are there */
    found_one: "{{count}} recipe",
    found_other: "{{count}} recipes",
    /** The same when there are only closest ones */
    foundClosest_one: "No match, {{count}} close recipe",
    foundClosest_other: "No match, {{count}} close recipes",
    /** Above a button that shows everyone's */
    othersHave: "None of yours or your household's match, but others have some.",
    /** The button in the line with what was picked */
    change: "Change",
    ready: "Ready to cook",
    almost: "Almost there",
    /** In place of the two above when nothing matches */
    closest: "Closest recipes",
    everything: "You have everything",
    missing: "Missing: {{foods}}",
    /** e.g. "Missing: rice, eggs, peas and 2 more" */
    missingMore_one: "Missing: {{foods}} and {{count}} more",
    missingMore_other: "Missing: {{foods}} and {{count}} more",
    /** Names the list, for screen readers */
    similar: "Similar recipes",
    shares: "Shares {{foods}}",
    /** Only the category and the time match */
    sameKind: "Same kind of dish",
    like: "Like {{title}}",
    /** count is the number of other picked recipes */
    likeMore: "Like {{title}} +{{count}}",
    failed: "The recipes could not be loaded.",
  },
};

export default find;
