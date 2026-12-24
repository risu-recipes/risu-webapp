import type { Translation } from "../../translation";
import type en from "../en/home";

const home: Translation<typeof en> = {
  search: {
    label: "Rezepte suchen",
    placeholder: "Rezepte suchen",
    filterAndSort: "Filtern und sortieren",
    filterAndSortActive: "Filtern und sortieren (aktiv)",
  },
  categories: {
    label: "Kategorie",
    all: "Alle",
    mine: "Meine",
    saved: "Gespeichert",
  },
  recipeCount_one: "{{count}} Rezept",
  recipeCount_other: "{{count}} Rezepte",
  /** Read out to screen readers when the list renders more cards while scrolling. */
  loadedCount_one: "{{shown}} von {{count}} Rezept angezeigt",
  loadedCount_other: "{{shown}} von {{count}} Rezepten angezeigt",
  sort: {
    custom: "eigene Reihenfolge",
    presets: {
      newest: "Neueste",
      rating: "Bewertung",
      quickest: "Schnellste",
      title: "A–Z",
    },
    summaries: {
      newest: "neueste zuerst",
      rating: "bestbewertete zuerst",
      quickest: "schnellste zuerst",
      title: "A–Z",
    },
  },
  recipeCard: {
    by: "von {{name}}",
    unavailable: "Nicht mehr verfügbar",
    deleted: "Gelöscht",
  },
  empty: {
    none: {
      title: "Noch keine Rezepte",
      description: "Füge dein erstes Rezept hinzu.",
      descriptionVisitor: "Bisher hat niemand ein Rezept geteilt.",
      add: "Rezept hinzufügen",
      import: "Rezept importieren",
      discover: "Entdecken öffnen",
      invite: "Familie einladen",
    },
    search: {
      title: "Keine Rezepte zu \"{{search}}\"",
      description: "Prüfe die Schreibweise oder versuche ein kürzeres Wort.",
      clear: "Suche löschen",
    },
    filters: {
      title: "Keine Rezepte zu diesen Filtern",
      description: "Nimm einen Filter weg.",
      reset: "Filter zurücksetzen",
    },
  },
  staples: {
    title: "Immer zu Hause",
    intro: "Diese zählen bei jeder Suche als vorhanden, damit sie Rezepten nicht fehlen. Nur du siehst diese Liste.",
    introHousehold: "Diese zählen bei jeder Suche als vorhanden, damit sie Rezepten nicht fehlen. Alle in deinem Haushalt teilen diese Liste.",
    add: "Lebensmittel hinzufügen",
    remove: "{{name}} entfernen",
    often: "Oft zu Hause",
    done: "Fertig",
    empty: "Noch keine Lebensmittel.",
    failed: "Die Lebensmittel, die immer zu Hause sind, konnten nicht geladen werden.",
    saveFailed: "Die Lebensmittel, die immer zu Hause sind, konnten nicht gespeichert werden.",
  },
  filterSheet: {
    title: "Filtern & sortieren",
    reset: "Zurücksetzen",
    sortBy: "Sortieren nach",
    totalTime: "Gesamtzeit",
    difficulty: "Schwierigkeit",
    labels: "Labels",
    visibility: "Wer es sehen kann",
    any: "Alle",
    under30Min: "Unter 30 Min.",
    under1Hour: "Unter 1 Std.",
    showResults_one: "{{count}} Rezept anzeigen",
    showResults_other: "{{count}} Rezepte anzeigen",
  },
};

export default home;
