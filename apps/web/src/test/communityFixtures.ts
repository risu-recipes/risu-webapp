import type { AdminCommunity, CommunityMember, CommunityRecipe, CommunityRecipeSummary } from "@risu/shared/community";
import { makeSharedRecipe } from "./shareFixtures";

const server = { key: "mias-key", name: "Mia's kitchen" };

/** A recipe of another server as Discover lists it */
export function makeCommunitySummary(patch: Partial<CommunityRecipeSummary> = {}): CommunityRecipeSummary {
  return {
    id: "m1",
    title: "Miso ramen",
    description: "",
    language: "en",
    difficulty: 2,
    prepTime: 600,
    cookingTime: 900,
    totalTime: 1500,
    server,
    ownerName: "Tom",
    categoryIds: [],
    otherCategories: [],
    stars: { average: 4.8, count: 31 },
    myCopyId: null,
    coverUrl: null,
    coverThumbUrl: null,
    coverPosition: { x: 50, y: 50 },
    createdAt: "2026-12-01T00:00:00.000Z",
    ...patch,
  };
}

/** The same recipe opened */
export function makeCommunityRecipe(patch: Partial<CommunityRecipe> = {}): CommunityRecipe {
  return {
    ...makeSharedRecipe({ title: "Miso ramen", owner: { displayName: "Tom" } }),
    id: "m1",
    server,
    ownerName: "Tom",
    categoryIds: [],
    otherCategories: [],
    stars: { average: 4.8, count: 31 },
    myCopyId: null,
    ...patch,
  };
}

export function makeMember(patch: Partial<CommunityMember> = {}): CommunityMember {
  return { ...server, origin: "https://kitchen.example.org", joinedAt: "2026-12-12T00:00:00.000Z", isSelf: false, isAdmin: false, recipeCount: 52, failingSince: null, needsUpdate: false, ...patch };
}

/** A community this server is the admin of, with one other server */
export function makeAdminCommunity(patch: Partial<AdminCommunity> = {}): AdminCommunity {
  const self = makeMember({ key: "own-key", name: "Jan's kitchen", origin: "https://recipes.example.com", isSelf: true, isAdmin: true, recipeCount: 1 });
  return { id: "c1", name: "Family kitchen", isAdmin: true, members: [self, makeMember()], invites: [], ...patch };
}
