import type { ShoppingRecipeGroup } from "@risu/shared/shopping";
import { communityRecipePath } from "@/utils/recipeUtils/communityRecipe";

/** The page of a group's recipe; null when it is gone */
export function listedRecipePath({ recipeId, outsideRef }: Pick<ShoppingRecipeGroup, "recipeId" | "outsideRef">): string | null {
  if (recipeId) return `/recipe/${recipeId}`;
  if (!outsideRef) return null;
  const [serverKey, id] = outsideRef.split("/");
  return communityRecipePath(serverKey, id);
}
