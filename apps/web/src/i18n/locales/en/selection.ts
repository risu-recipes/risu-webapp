/** Several recipes on My recipes, selected and changed together. */
const selection = {
  /** The button above the list */
  start: "Select recipes",
  stop: "Stop selecting",
  count_one: "{{count}} selected",
  count_other: "{{count}} selected",
  all: "Select all",
  none: "Select none",
  bar: {
    /** Names the group of buttons for screen readers */
    label: "For the selected recipes",
    collections: "Collections",
    categories: "Categories",
    labels: "Labels",
    more: "More",
  },
  ownOnly_one: "For your {{count}} own recipe",
  ownOnly_other: "For your {{count}} own recipes",
  /** Only some of the selected recipes can get labels of one's own */
  someOnly_one: "For {{count}} of the {{total}} recipes",
  someOnly_other: "For {{count}} of the {{total}} recipes",
  sheet: {
    /** How many of the selected recipes have a category, a label or a collection */
    all: "All {{total}}",
    both: "Both",
    some: "{{holding}} of {{total}}",
    apply: "Apply",
  },
  done: {
    collections_one: "Collections of {{count}} recipe changed",
    collections_other: "Collections of {{count}} recipes changed",
    categories_one: "Categories of {{count}} recipe changed",
    categories_other: "Categories of {{count}} recipes changed",
    labels_one: "Labels of {{count}} recipe changed",
    labels_other: "Labels of {{count}} recipes changed",
    visibility_one: "Visibility of {{count}} recipe changed",
    visibility_other: "Visibility of {{count}} recipes changed",
    /** Some may have been on it already */
    shopping_one: "{{count}} recipe is on the shopping list",
    shopping_other: "{{count}} recipes are on the shopping list",
    shoppingAlready: "Everything was on the shopping list already",
    exported_one: "{{count}} recipe exported",
    exported_other: "{{count}} recipes exported",
    deleted_one: "{{count}} recipe deleted",
    deleted_other: "{{count}} recipes deleted",
    unsaved_one: "{{count}} recipe removed from your saved recipes",
    unsaved_other: "{{count}} recipes removed from your saved recipes",
  },
  more: {
    shopping: "Add to shopping list",
    shoppingLimit: "For at most {{max}} recipes",
    visibility: "Visibility",
    export: "Export as JSON",
    delete: "Delete",
  },
  delete: {
    title_one: "Delete {{count}} recipe?",
    title_other: "Delete {{count}} recipes?",
    /** When none of them is one's own, so nothing is deleted */
    unsaveTitle_one: "Remove {{count}} recipe from saved?",
    unsaveTitle_other: "Remove {{count}} recipes from saved?",
    unsave: "Remove",
    own_one: "Your recipe “{{title}}” and its photos are deleted for good.",
    own_other: "Your {{count}} own recipes and their photos are deleted for good.",
    /** Other people's recipes: one by its title, more by their number */
    saved_one: "“{{title}}” is by {{name}} and only leaves your saved recipes.",
    saved_other: "{{count}} recipes by others only leave your saved recipes.",
    household_one: "“{{title}}” is by {{name}} from your household and stays.",
    household_other: "{{count}} recipes from your household stay.",
  },
  failed: "That did not work. Try again.",
  undoFailed: "Could not take it back.",
  errors: {
    gone: "One of these recipes is gone. Nothing was changed.",
    collectionFull: "A collection holds at most 500 recipes. Nothing was changed.",
  },
};

export default selection;
