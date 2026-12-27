import type { PicturePosition } from "./image";
import type { LinkedFood, RecipeInput, RecipeNutrition } from "./recipe";
import { z } from "zod";

export const maxShareLinkDays = 365;

/** Active (not revoked or expired); more gives 409 `share_link_limit` */
export const maxShareLinksPerRecipe = 20;

/** No `expiresInDays`: valid until revoked */
export const createShareLinkSchema = z.strictObject({ expiresInDays: z.number().int().min(1).max(maxShareLinkDays).optional() });
export type CreateShareLinkInput = z.output<typeof createShareLinkSchema>;

export interface ShareLink {
  id: string;
  recipeId: string;
  /**
   * `<public_url>/s/<token>`; only for its creator, and API keys need `share_links:write`, since the URL alone
   * opens the recipe
   */
  url: string | null;
  /** ISO */
  createdAt: string;
  expiresAt: string | null;
  /** Stays listed until revoked */
  expired: boolean;
}

/** The `url` stays visible in lists */
export interface CreatedShareLink {
  link: ShareLink;
  token: string;
  /** `<public_url>/s/<token>` */
  url: string;
}

export interface MyShareLink extends ShareLink {
  recipe: { id: string; title: string };
}

/** No `url`, so the export file cannot open the recipe */
export type ExportedShareLink = Omit<MyShareLink, "url">;

/** Leaves out everything personal: ids, labels, ratings and visibility */
export type SharedRecipe = Pick<
  RecipeInput,
  "title" | "description" | "language" | "difficulty" | "prepTime" | "cookingTime" | "amountsTo" | "ingredientCategories" | "stepCategories" | "note" | "sources"
> & {
  owner: { displayName: string };
  /** Seconds */
  totalTime: number;
  createdAt: string;
  updatedAt: string;
  /** Work with the link alone */
  coverUrl: string | null;
  coverThumbUrl: string | null;
  coverPosition: PicturePosition;
  /** By step id, only with pictures */
  stepPictureUrls: Record<string, string>;
  ingredientFoods: Record<string, LinkedFood>;
  nutrition: RecipeNutrition | null;
};
