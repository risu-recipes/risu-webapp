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
  /** The sheet of foods that count as there in every search */
  staples: {
    title: "Pantry basics",
    /** The row that opens the list: "Salt, black pepper, olive oil and 3 more" */
    summaryMore_one: "{{foods}} and {{count}} more",
    summaryMore_other: "{{foods}} and {{count}} more",
    intro: "These count as available in every search.",
    introHousehold: "These count as available in every search, for everyone in your household.",
    add: "Add a food",
    remove: "Remove {{name}}",
    often: "Often in the pantry",
    done: "Done",
    empty: "No foods yet.",
    failed: "Your pantry basics could not be loaded.",
    saveFailed: "Could not save your pantry basics.",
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
