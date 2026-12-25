import type { PicturePosition } from "./image";
import type { RecipeSummary } from "./recipe";
import type { SharedRecipe } from "./share";
import { z } from "zod";
import { communityNameMaxLength } from "./peer";
import { createReportSchema } from "./report";

/** What the app itself shows of communities. How servers talk to each other is in ./peer.ts */

/** A recipe's server, as people see it */
export interface CommunityServer {
  /** Its public key, which stays when its name or address changes */
  key: string;
  name: string;
}

/** Fields a recipe of another server has instead of the ones that only make sense where it is stored (owner id, visibility, labels) */
export interface CommunityRecipeMeta {
  id: string;
  server: CommunityServer;
  ownerName: string;
  /** The categories of this server with the same names */
  categoryIds: string[];
  /** Names of its categories that this server does not have */
  otherCategories: string[];
  /** What the people of its own server gave it; nobody else can rate it */
  stars: { average: number | null; count: number };
  /** The viewer's own copy of it, the newest one; null when they have none */
  myCopyId: string | null;
}

/** A recipe of another server in Discover */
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

/** `GET /api/v1/communities/servers/:key/recipes/:id`: the whole recipe, asked from its server at that moment */
export type CommunityRecipe = SharedRecipe & CommunityRecipeMeta;

/** An entry of `GET /api/v1/discover`; ones of other servers only when `from` asks for them */
export type DiscoverRecipe = RecipeSummary | CommunityRecipeSummary;

export function isCommunityRecipe(recipe: DiscoverRecipe): recipe is CommunityRecipeSummary {
  return "server" in recipe;
}

/** An entry of `GET /api/v1/communities`: the ones this server is in, for the filter in Discover */
export interface CommunityName {
  id: string;
  name: string;
  /** The other servers in it */
  servers: CommunityServer[];
}

/** Body of `POST /api/v1/communities/servers/:key/recipes/:id/report` */
export const communityReportSchema = createReportSchema.pick({ reason: true, note: true });
export type CommunityReportInput = z.output<typeof communityReportSchema>;

export interface CommunityMember extends CommunityServer {
  /** Its address, like `https://recipes.example.org` */
  origin: string;
  joinedAt: string;
  /** This server */
  isSelf: boolean;
  isAdmin: boolean;
  /** Recipes it shares; null until its list was read once */
  recipeCount: number | null;
  /** Since when it does not answer; null while it does */
  failingSince: string | null;
  /** It runs a version this server does not understand */
  needsUpdate: boolean;
}

export interface CommunityInvite {
  id: string;
  /** Who it is for */
  label: string;
  expiresAt: string;
}

/** A community as the admin of a member server sees it */
export interface AdminCommunity {
  id: string;
  name: string;
  /** Whether this server is the one that invites and removes members */
  isAdmin: boolean;
  /** This server first, then by the day they joined */
  members: CommunityMember[];
  /** Open ones; always empty unless `isAdmin` */
  invites: CommunityInvite[];
}

/** `GET /api/v1/admin/communities` */
export interface AdminCommunities {
  items: AdminCommunity[];
  /** The address other servers reach this one at (`server.public_url`) */
  origin: string;
}

/** `GET /api/v1/admin/communities/address`: whether other servers can probably reach this one. `needs_https`: they never can */
export interface CommunityAddress {
  origin: string;
  status: "ok" | "needs_https" | "unreachable";
}

export const createCommunitySchema = z.strictObject({ name: z.string().trim().min(1).max(communityNameMaxLength) });

export const communityInviteLabelMaxLength = 100;
export const createCommunityInviteSchema = z.strictObject({ label: z.string().trim().min(1).max(communityInviteLabelMaxLength) });

/** The link is only in this answer: the server keeps a hash of it */
export interface CreatedCommunityInvite {
  invite: CommunityInvite;
  link: string;
}

export const joinCommunitySchema = z.strictObject({ link: z.string().trim().min(1).max(500) });

/** What an invite leads to, before joining: `POST /api/v1/admin/communities/preview` */
export interface CommunityPreview {
  name: string;
  servers: { name: string; origin: string; isAdmin: boolean }[];
}
