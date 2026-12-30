import type { PicturePosition } from "./image";
import type { Recipe, RecipeSummary } from "./recipe";
import type { SharedRecipe } from "./share";
import { z } from "zod";
import { communityNameMaxLength } from "./peer";
import { createReportSchema } from "./report";

/** Community data for the app itself; server-to-server is in ./peer.ts */

export interface CommunityServer {
  /** Stays when name or address changes */
  key: string;
  name: string;
}

/**
 * Fields a recipe of another server has in place of those that only make sense where it is stored (owner id,
 * visibility, labels)
 */
export interface CommunityRecipeMeta {
  id: string;
  /** Or a recipe source an admin added, see `isSourceKey` (./source.ts) */
  server: CommunityServer;
  ownerName: string;
  /** This server's categories with the same names */
  categoryIds: string[];
  /** Its category names this server does not have */
  otherCategories: string[];
  /** Ratings from the recipe's own server; nobody else can rate it */
  stars: { average: number | null; count: number };
  /** The viewer's newest copy of the recipe; null when they have none */
  myCopyId: string | null;
}

export interface CommunityRecipeSummary extends CommunityRecipeMeta {
  title: string;
  description: string;
  language: string;
  difficulty: number;
  /** Seconds */
  prepTime: number;
  cookingTime: number;
  totalTime: number;
  coverUrl: string | null;
  coverThumbUrl: string | null;
  coverPosition: PicturePosition;
  createdAt: string;
}

/**
 * `GET /api/v1/communities/servers/:key/recipes/:id`, fetched live from its server, and
 * `GET /api/v1/sources/:key/recipes/:id`
 */
export type CommunityRecipe = SharedRecipe & CommunityRecipeMeta & Pick<Recipe, "unsuitable"> & {
  /** The recipe's page at its source; null for recipes of other servers */
  originalUrl: string | null;
};

/** `GET /api/v1/discover`; other servers' only when `from` asks */
export type DiscoverRecipe = RecipeSummary | CommunityRecipeSummary;

export function isCommunityRecipe(recipe: DiscoverRecipe): recipe is CommunityRecipeSummary {
  return "server" in recipe;
}

export interface CommunityName {
  id: string;
  name: string;
  servers: CommunityServer[];
}

/** Body of `POST /api/v1/communities/servers/:key/recipes/:id/report` */
export const communityReportSchema = createReportSchema.pick({ reason: true, note: true });
export type CommunityReportInput = z.output<typeof communityReportSchema>;

export interface CommunityMember extends CommunityServer {
  /** Like `https://recipes.example.org` */
  origin: string;
  joinedAt: string;
  isSelf: boolean;
  isAdmin: boolean;
  /** Recipes the server shares; null until its list was read once */
  recipeCount: number | null;
  /** Since when the server does not answer; null while it does */
  failingSince: string | null;
  /** It runs a version this server does not understand */
  needsUpdate: boolean;
}

export interface CommunityInvite {
  id: string;
  label: string;
  expiresAt: string;
}

export interface AdminCommunity {
  id: string;
  name: string;
  /** Whether this server invites and removes members */
  isAdmin: boolean;
  /** This server first, then by the day they joined */
  members: CommunityMember[];
  /** Open ones; empty unless `isAdmin` */
  invites: CommunityInvite[];
}

export interface AdminCommunities {
  items: AdminCommunity[];
  /** How other servers reach this one (`server.public_url`) */
  origin: string;
}

/** `GET /api/v1/admin/communities/address`. `needs_https`: others can never reach this server */
export interface CommunityAddress {
  origin: string;
  status: "ok" | "needs_https" | "unreachable";
}

export const createCommunitySchema = z.strictObject({ name: z.string().trim().min(1).max(communityNameMaxLength) });

export const communityInviteLabelMaxLength = 100;
export const createCommunityInviteSchema = z.strictObject({ label: z.string().trim().min(1).max(communityInviteLabelMaxLength) });

/** Only in this answer: the server keeps a hash */
export interface CreatedCommunityInvite {
  invite: CommunityInvite;
  link: string;
}

export const joinCommunitySchema = z.strictObject({ link: z.string().trim().min(1).max(500) });

export interface CommunityPreview {
  name: string;
  servers: { name: string; origin: string; isAdmin: boolean }[];
}
