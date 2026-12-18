import type { Translation } from "../../translation";
import type en from "../en/labels";

const labels: Translation<typeof en> = {
  title: "Labels",
  listLabel: "Labels",
  newLabel: "Neues Label",
  hint: "Labels gelten für alle auf dieser Instanz. Jeder markiert damit seine eigenen Rezepte.",
  empty: "Noch keine Labels",
  moveUp: "{{text}} nach oben",
  moveDown: "{{text}} nach unten",
  edit: "{{text}} bearbeiten",
  toast: {
    added: "Label hinzugefügt",
    saved: "Label gespeichert",
    saveFailed: "Label konnte nicht gespeichert werden",
    deleted: "Label gelöscht",
    deleteFailed: "Label konnte nicht gelöscht werden",
    orderFailed: "Reihenfolge konnte nicht gespeichert werden",
  },
  deleteDialog: {
    title: "„{{text}}“ löschen?",
    description: "Es wird von allen Rezepten entfernt, die es haben. Die Rezepte bleiben.",
  },
  sheet: {
    newTitle: "Neues Label",
    editTitle: "Label bearbeiten",
    text: "Text",
    textPlaceholder: "Ausprobieren",
    textRequired: "Gib einen Text ein",
    colour: "Farbe",
    icon: "Symbol",
    preview: "Vorschau",
    previewHint: "So erscheint es auf Rezeptkarten",
    delete: "Löschen",
    save: "Speichern",
  },
  icons: {
    sparkles: "Funkeln",
    badge: "Abzeichen",
    wrench: "Schraubenschlüssel",
    flag: "Flagge",
    bookmark: "Lesezeichen",
    star: "Stern",
    heart: "Herz",
    flame: "Flamme",
    leaf: "Blatt",
    thumbsUp: "Daumen hoch",
    clock: "Uhr",
    chef: "Kochmütze",
  },
};

export default labels;
