import type { ImportedRecipeResult } from "@risu/shared/recipe";

export function coverFile({ cover }: Pick<ImportedRecipeResult, "cover">): File | undefined {
  if (!cover) return undefined;
  const bytes = Uint8Array.from(atob(cover.data), (char) => char.charCodeAt(0));
  return new File([bytes], "cover", { type: cover.contentType });
}
