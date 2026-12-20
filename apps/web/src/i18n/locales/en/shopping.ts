/** Shopping list and the "add to shopping list" button. */
const shopping = {
  title: "Shopping list",
  householdTitle: "{{name}} shopping list",
  clearChecked: "Clear checked ({{count}})",
  logInHint: "Log in to see your shopping list.",
  empty: {
    title: "Your shopping list is empty",
    description: "Add ingredients from a recipe page, or type an item above.",
  },
  checked: "In the cart ({{count}})",
  saveFailed: "Couldn't save your shopping list",
  undo: "Undo",
  removed: "Removed “{{title}}”",
  clearedAll: "Cleared the shopping list",
  cleared_one: "Cleared {{count}} checked item",
  cleared_other: "Cleared {{count}} checked items",
  addItem: {
    label: "Add an item",
    placeholder: "Add an item…",
    submit: "Add item",
  },
  mode: {
    label: "View",
    recipes: "By recipe",
    merged: "Merged",
  },
  manual: {
    title: "Other items",
    delete: "Delete {{name}}",
    edit: "Edit {{name}}",
    editLabel: "Change {{name}}",
    save: "Save item",
  },
  menu: {
    label: "List options",
    clear: "Clear list",
  },
  merged: {
    title: "Merged ingredients",
    from_one: "from {{count}} recipe: {{titles}}",
    from_other: "from {{count}} recipes: {{titles}}",
  },
  group: {
    remove: "Remove {{title}} from the list",
    servingsOf: "Servings of {{title}}",
    factorOf: "Amount of {{title}}",
  },
  addButton: {
    logIn: "Log in to add to shopping list",
    update: "Update shopping list",
    added: "Added to shopping list",
    add: "Add to shopping list",
  },
};

export default shopping;
