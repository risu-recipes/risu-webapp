import type { LinkedFood, RecipeInput, RecipeNutrition } from "./recipe";
import { z } from "zod";

export const maxShareLinkDays = 365;

/** Links of one recipe that work at the same time (not revoked, not expired); more answer 409 `share_link_limit` */
export const maxShareLinksPerRecipe = 20;

/** Body of `POST /api/v1/recipes/:id/share-links`; without `expiresInDays` the link stays valid until revoked */
export const createShareLinkSchema = z.strictObject({ expiresInDays: z.number().int().min(1).max(maxShareLinkDays).optional() });
export type CreateShareLinkInput = z.output<typeof createShareLinkSchema>;

export interface ShareLink {
  id: string;
  recipeId: string;
  /** ISO times */
  createdAt: string;
  expiresAt: string | null;
  /** Whether `expiresAt` has passed; such links stay in the list until they are revoked */
  expired: boolean;
}

/** `POST /api/v1/recipes/:id/share-links`: the only time the token and link are shown */
export interface CreatedShareLink {
  link: ShareLink;
  token: string;
  /** `<public_url>/s/<token>` */
  url: string;
}

/** An entry of `GET /api/v1/me/share-links` */
export interface MyShareLink extends ShareLink {
  recipe: { id: string; title: string };
}

/** `GET /api/v1/shared/:token`: a recipe without anything personal (no ids, labels, ratings, visibility) */
export type SharedRecipe = Pick<
  RecipeInput,
  "title" | "description" | "language" | "difficulty" | "prepTime" | "cookingTime" | "amountsTo" | "ingredientCategories" | "stepCategories" | "note" | "sources"
> & {
  owner: { displayName: string };
  /** Prep plus cooking time, seconds */
  totalTime: number;
  createdAt: string;
  updatedAt: string;
  /** Image URLs that work with the link alone; null without a cover */
  coverUrl: string | null;
  coverThumbUrl: string | null;
  /** By step id, only for steps that have a picture */
  stepPictureUrls: Record<string, string>;
  /** As on `Recipe`: the food of each linked ingredient, by ingredient id */
  ingredientFoods: Record<string, LinkedFood>;
  /** As on `Recipe` */
  nutrition: RecipeNutrition | null;
};
