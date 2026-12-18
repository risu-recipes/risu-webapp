import type { Translation } from "../../translation";
import type en from "../en/categories";

const categories: Translation<typeof en> = {
  title: "Kategorien",
  listLabel: "Kategorien",
  newCategory: "Neue Kategorie",
  intro: "Eine neue Instanz startet mit Frühstück, Mittagessen, Abendessen und Dessert. Du kannst sie umbenennen oder löschen.",
  edit: "{{name}} bearbeiten",
  toast: {
    added: "Kategorie hinzugefügt",
    saved: "Kategorie gespeichert",
    saveFailed: "Kategorie konnte nicht gespeichert werden",
    deleted: "Kategorie gelöscht",
    deleteFailed: "Kategorie konnte nicht gelöscht werden",
  },
  deleteDialog: {
    title: "„{{name}}“ löschen?",
    description_one: "{{count}} Rezept verwendet sie. Sie wird dort entfernt, das Rezept bleibt.",
    description_other: "{{count}} Rezepte verwenden sie. Sie wird dort entfernt, die Rezepte bleiben.",
    unused: "Kein Rezept verwendet sie.",
  },
  dialog: {
    newTitle: "Neue Kategorie",
    editTitle: "Kategorie bearbeiten",
    name: "Name",
    namePlaceholder: "Abendessen",
    nameRequired: "Gib einen Namen ein",
    icon: "Symbol",
    colour: "Farbe",
    colourWithName: "Farbe · {{name}}",
    noColour: "Keine Farbe",
    delete: "Löschen",
    save: "Speichern",
  },
  hint: {
    recipes_one: "{{count}} Rezept",
    recipes_other: "{{count}} Rezepte",
  },
};

export default categories;
