import type en from "../en/categories";
import type { Translation } from "@/i18n/translation";

const categories: Translation<typeof en> = {
  title: "Kategorien",
  listLabel: "Kategorien",
  newCategory: "Neue Kategorie",
  intro: "Ein neuer Server startet mit Frühstück, Mittagessen, Abendessen und Dessert. Du kannst sie umbenennen oder löschen.",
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
    nutrition: "Nährwerte",
    mealShare: "Anteil am Tag",
    mealShareHint: "Wie viel vom Tag einer Person eine Mahlzeit dieser Kategorie ist. Die Nährwertkarte schlägt danach Portionen vor. Lass das Feld leer für Kategorien, die keine Mahlzeit sind, wie Schnell & einfach.",
    delete: "Löschen",
    save: "Speichern",
  },
  hint: {
    recipes_one: "{{count}} Rezept",
    recipes_other: "{{count}} Rezepte",
    recipesWithShare_one: "{{count}} Rezept · <share>{{share}} des Tages</share>",
    recipesWithShare_other: "{{count}} Rezepte · <share>{{share}} des Tages</share>",
  },
  sharesHint: "Der Anteil am Tag bestimmt, wie viele Portionen die Nährwertkarte vorschlägt. Rezepte in keiner Kategorie mit Anteil zählen als Hauptmahlzeit, {{share}}.",
};

export default categories;
