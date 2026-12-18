/** Category admin page. */
const categories = {
  title: "Categories",
  listLabel: "Categories",
  newCategory: "New category",
  intro: "A fresh instance starts with Breakfast, Lunch, Dinner and Dessert. You can rename or delete them.",
  edit: "Edit {{name}}",
  toast: {
    added: "Category added",
    saved: "Category saved",
    saveFailed: "Could not save the category",
    deleted: "Category deleted",
    deleteFailed: "Could not delete the category",
  },
  deleteDialog: {
    title: "Delete “{{name}}”?",
    description_one: "{{count}} recipe uses it. It will be removed from it; the recipe stays.",
    description_other: "{{count}} recipes use it. It will be removed from them; the recipes stay.",
    unused: "No recipe uses it.",
  },
  dialog: {
    newTitle: "New category",
    editTitle: "Edit category",
    name: "Name",
    namePlaceholder: "Dinner",
    nameRequired: "Enter a name",
    icon: "Icon",
    colour: "Colour",
    colourWithName: "Colour · {{name}}",
    noColour: "No colour",
    delete: "Delete",
    save: "Save",
  },
  /** Second line of a category row. */
  hint: {
    recipes_one: "{{count}} recipe",
    recipes_other: "{{count}} recipes",
  },
};

export default categories;
