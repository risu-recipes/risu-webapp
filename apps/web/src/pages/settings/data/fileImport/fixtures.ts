import type { ImportJob, ImportPreview, ImportSummary } from "@risu/shared/import";

export function previewOf(overrides: Partial<ImportPreview> = {}): ImportPreview {
  return {
    id: "imp-1",
    fileName: "risu-export-mia-2026-12-21.zip",
    sizeBytes: 18_000_000,
    format: "risu-export",
    source: { name: "Mia", exportedAt: "2026-12-21T10:00:00.000Z" },
    counts: { recipes: 42, pictures: 128, collections: 5, cooked: 210, ratings: 37, planEntries: 3, shoppingItems: 4 },
    duplicates: ["Green Thai curry", "Pancakes", "Mia's Secret Chili"],
    duplicateCount: 3,
    offers: { collections: true, history: true, planning: true },
    warnings: [],
    ...overrides,
  };
}

export function summaryOf(overrides: Partial<ImportSummary["imported"]> = {}, skipped: Partial<ImportSummary["skipped"]> = {}): ImportSummary {
  return {
    imported: { recipes: 39, pictures: 124, collections: 5, cooked: 210, ratings: 37, labels: 8, newCategories: 3, planEntries: 0, shoppingItems: 0, ...overrides },
    skipped: { duplicates: ["Green Thai curry", "Pancakes", "Mia's Secret Chili"], recipes: 0, pictures: 4, categories: 0, labels: 0, savedRecipes: 6, savedCollections: 0, otherEntries: 0, ...skipped },
  };
}

export function jobOf(state: ImportJob["state"], overrides: Partial<ImportJob> = {}): ImportJob {
  return {
    id: "imp-1",
    state,
    preview: previewOf(),
    progress: state === "ready" ? null : { recipes: { done: 18, total: 39 }, pictures: { done: 52, total: 128 } },
    summary: state === "done" ? summaryOf() : null,
    ...overrides,
  };
}
