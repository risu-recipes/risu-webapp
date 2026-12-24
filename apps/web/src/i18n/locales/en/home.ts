/** Recipe list, search, filters and sorting. */
const home = {
  search: {
    label: "Search recipes",
    placeholder: "Search recipes",
    filterAndSort: "Filter and sort",
    filterAndSortActive: "Filter and sort (active)",
  },
  categories: {
    label: "Category",
    all: "All",
    mine: "Mine",
    saved: "Saved",
  },
  /** e.g. "1 recipe", "24 recipes". */
  recipeCount_one: "{{count}} recipe",
  recipeCount_other: "{{count}} recipes",
  /** Read out to screen readers when the list renders more cards while scrolling. */
  loadedCount_one: "Showing {{shown}} of {{count}} recipe",
  loadedCount_other: "Showing {{shown}} of {{count}} recipes",
  sort: {
    /** Shown in the count line when the URL holds a sort no preset matches. */
    custom: "custom order",
    presets: {
      newest: "Newest",
      rating: "Rating",
      quickest: "Quickest",
      title: "A–Z",
    },
    /** Used in the count line, e.g. "24 recipes · newest first". */
    summaries: {
      newest: "newest first",
      rating: "best rated first",
      quickest: "quickest first",
      title: "A–Z",
    },
  },
  recipeCard: {
    by: "by {{name}}",
    unavailable: "No longer available",
    deleted: "Deleted",
  },
  empty: {
    none: {
      title: "No recipes yet",
      description: "Add your first recipe to get started.",
      descriptionVisitor: "Nobody has shared a recipe yet.",
      add: "Add recipe",
      import: "Import a recipe",
      discover: "Browse Discover",
      invite: "Invite your family",
    },
    search: {
      title: "No recipes match \"{{search}}\"",
      description: "Check the spelling or try a shorter word.",
      clear: "Clear search",
    },
    filters: {
      title: "No recipes match these filters",
      description: "Try taking a filter away.",
      reset: "Reset filters",
    },
  },
  /** "What I have": recipes for the foods at home (`/?view=have`) */
  have: {
    chip: "What I have",
    input: "Foods you have",
    chosen: "Chosen foods",
    removeFood: "Remove",
    placeholder: "Add what you have, like eggs",
    addMore: "Add more",
    suggestions: "Foods",
    popular: "Your recipes use these most",
    /** "salt, pepper, olive oil and 3 more" */
    staplesMore: "{{names}} and {{count}} more",
    /** count is the number of foods: "salt counts as there", "salt and pepper count as there" */
    staples_one: "<strong>Always at home:</strong> {{list}} counts as there",
    staples_other: "<strong>Always at home:</strong> {{list}} count as there",
    staplesNone: "<strong>Always at home:</strong> nothing yet",
    editStaples: "Edit",
    startTitle: "What can you cook today?",
    startText: "Add what is in your fridge and cupboard. Risu shows the recipes you can make, and what is missing for the others.",
    scope: "Which recipes",
    scopeMine: "Mine & household",
    scopeEveryone: "Everyone",
    ready: "Ready to cook",
    almost: "Almost",
    almostCount: "{{count}} · one thing missing",
    twoMissing_one: "{{count}} recipe with 2 missing",
    twoMissing_other: "{{count}} recipes with 2 missing",
    uses: "uses {{foods}}",
    missing: "Missing: {{foods}}",
    emptyTitle: "No recipes for these foods yet",
    emptyText: "Add a few more foods, or look at everyone's recipes.",
    failed: "The recipes for your foods could not be loaded.",
  },
  /** The sheet of foods that count as there in every search */
  staples: {
    title: "Always at home",
    intro: "These count as there in every search, so recipes are not missing them. Only you see this list.",
    introHousehold: "These count as there in every search, so recipes are not missing them. Everyone in your household shares this list.",
    add: "Add a food",
    remove: "Remove {{name}}",
    often: "Often at home",
    done: "Done",
    empty: "No foods yet.",
    failed: "The foods that are always at home could not be loaded.",
    saveFailed: "Could not save the foods that are always at home.",
  },
  filterSheet: {
    title: "Filter & sort",
    reset: "Reset",
    sortBy: "Sort by",
    totalTime: "Total time",
    difficulty: "Difficulty",
    labels: "Labels",
    visibility: "Who can see it",
    any: "Any",
    under30Min: "Under 30 min",
    under1Hour: "Under 1 h",
    showResults_one: "Show {{count}} recipe",
    showResults_other: "Show {{count}} recipes",
  },
};

export default home;
