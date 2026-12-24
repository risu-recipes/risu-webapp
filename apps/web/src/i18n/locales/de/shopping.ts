import type { Translation } from "../../translation";
import type en from "../en/shopping";

const shopping: Translation<typeof en> = {
  title: "Einkaufsliste",
  householdTitle: "Einkaufsliste {{name}}",
  clearChecked: "Leeren",
  clearCheckedLabel: "Wagen leeren",
  logInHint: "Melde dich an, um deine Einkaufsliste zu sehen.",
  empty: {
    title: "Deine Einkaufsliste ist leer",
    description: "Füge Zutaten auf einer Rezeptseite hinzu oder gib oben einen Artikel ein.",
  },
  checked: "Im Wagen",
  saveFailed: "Deine Einkaufsliste konnte nicht gespeichert werden",
  undo: "Rückgängig",
  removed: "„{{title}}“ entfernt",
  clearedAll: "Einkaufsliste geleert",
  cleared_one: "{{count}} abgehakter Artikel entfernt",
  cleared_other: "{{count}} abgehakte Artikel entfernt",
  addItem: {
    label: "Artikel hinzufügen",
    placeholder: "Artikel hinzufügen…",
    submit: "Artikel hinzufügen",
  },
  mode: {
    label: "Ansicht",
    recipes: "Nach Rezept",
    merged: "Zusammengefasst",
  },
  manual: {
    title: "Weitere Artikel",
    options: "Optionen für {{name}}",
    editTitle: "Artikel bearbeiten",
    item: "Artikel",
    remove: "Von der Liste entfernen",
  },
  menu: {
    label: "Listenoptionen",
    clear: "Liste leeren",
  },
  merged: {
    from: "aus {{titles}}",
  },
  group: {
    options: "Optionen für {{title}}",
    remove: "Von der Liste entfernen",
    servings: "Portionen",
    factor: "Menge",
  },
  addButton: {
    logIn: "Anmelden, um auf die Einkaufsliste zu setzen",
    update: "Einkaufsliste aktualisieren",
    added: "Auf der Einkaufsliste",
    add: "Auf die Einkaufsliste",
  },
};

export default shopping;
