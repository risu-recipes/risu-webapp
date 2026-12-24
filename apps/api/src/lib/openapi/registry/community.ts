import type { BatchCollectionDeleteResult, BatchCollectionVisibilityResult } from "@risu/shared/collectionBatch";
import type { CreatedHouseholdInvite, HouseholdInvite, HouseholdInvitee } from "@risu/shared/household";
import type { CollectionContents } from "@risu/shared/recipeBatch";
import { collectionListQuerySchema, collectionOrderSchema, collectionVisibilities, createCollectionSchema, publicCollectionsQuerySchema, updateCollectionSchema } from "@risu/shared/collection";
import { batchCollectionIdsSchema, batchCollectionVisibilitySchema, maxBatchCollections } from "@risu/shared/collectionBatch";
import { acceptHouseholdInviteSchema, acceptHouseholdLinkSchema, createHouseholdInviteSchema, createHouseholdSchema, handOverSchema, householdInviteeSearchSchema, householdLinkSchema, updateHouseholdSchema } from "@risu/shared/household";
import { picturePositionSchema } from "@risu/shared/image";
import { createReportSchema } from "@risu/shared/report";
import { profileQuerySchema } from "@risu/shared/user";
import { usernameAvailabilityQuerySchema } from "@risu/shared/username";
import { z } from "zod";
import { tagged } from "../routeDoc";
import { answer, anyObject, itemsOf, named, usernameAvailabilitySchema, userProfileSchema } from "../schemas";

const collections = tagged("Collections");
const images = tagged("Images");
const household = tagged("Household");
const community = tagged("Community");

const householdAnswer = named("HouseholdAnswer", z.object({ household: anyObject.nullable() }));
const inviteUser = {
  userId: z.string(),
  username: z.string().describe("The profile is at /u/:username in the web app"),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
};
const householdInvitees = answer<{ users: HouseholdInvitee[] }>()(
  "HouseholdInvitees",
  z.object({
    users: z.array(
      z.object({
        ...inviteUser,
        status: z.enum(["invitable", "member", "invited"]).describe("`member`: already in your household (you too); `invited`: has an open invite from it"),
      })
    ),
  })
);
const householdInvite = z.object({
  id: z.string(),
  status: z.enum(["open", "used", "declined", "revoked", "expired"]),
  targetUserId: z.string().nullable(),
  targetUser: z.object(inviteUser).nullable().describe("Who it is for, when invited by userId or username; null for email and link invites"),
  targetEmail: z.string().nullable(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});
const householdInvites = answer<{ invites: HouseholdInvite[] }>()("HouseholdInvites", z.object({ invites: z.array(householdInvite) }));
const createdHouseholdInvite = answer<{ invite: CreatedHouseholdInvite }>()(
  "CreatedHouseholdInvite",
  z.object({ invite: householdInvite.extend({ token: z.string().describe("Shown only once"), link: z.string().describe("<public_url>/household/join?token=...") }) })
);

const allOrNothing = `All or nothing, up to ${maxBatchCollections} collections: one that is gone or not open to you answers \`404 collections_gone\` and nothing happens.`;

export const communityRoutes = [
  collections.get("/api/v1/collections", "List your collections", "session", { query: collectionListQuerySchema, response: itemsOf("CollectionList") }),
  collections.post("/api/v1/collections", "Create a collection", "session", { body: createCollectionSchema, response: anyObject, status: 201 }),
  collections.get("/api/v1/collections/contents", "List your own collections with the ids of their recipes", "session", {
    response: answer<{ items: CollectionContents[] }>()("CollectionContents", z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), visibility: z.enum(collectionVisibilities), recipeIds: z.array(z.string()) })) })),
  }),
  collections.post("/api/v1/collections/batch/visibility", "Set who can see many of your collections", "session", {
    description: `Of your own collections only (403 otherwise). ${allOrNothing} Send \`before\` as \`changes\` to undo it.`,
    body: batchCollectionVisibilitySchema,
    response: answer<BatchCollectionVisibilityResult>()("BatchCollectionVisibility", z.object({ before: z.array(z.object({ visibility: z.enum(collectionVisibilities), collectionIds: z.array(z.string()) })) })),
  }),
  collections.post("/api/v1/collections/batch/delete", "Delete many collections", "session", {
    description: `Your own collections are deleted for good, their recipes stay; other people's that you saved only leave your saved ones; any other collection answers 403. ${allOrNothing}`,
    body: batchCollectionIdsSchema,
    response: answer<BatchCollectionDeleteResult>()("BatchCollectionDelete", z.object({ deleted: z.number().int(), unsaved: z.number().int() })),
  }),
  collections.get("/api/v1/collections/public", "List public collections", "optional", { query: publicCollectionsQuerySchema, response: anyObject }),
  collections.get("/api/v1/collections/:id", "Get a collection", "optional", { response: anyObject }),
  collections.patch("/api/v1/collections/:id", "Change a collection", "session", { body: updateCollectionSchema, response: anyObject }),
  collections.delete("/api/v1/collections/:id", "Delete a collection", "session", { description: "Its cover picture goes with it." }),
  collections.put("/api/v1/collections/:id/cover", "Upload the collection's own cover picture", "session", {
    body: "image",
    rateLimited: true,
    description: "Owner only. Shown instead of the first recipe's picture; the collection then has `hasCover` and a new `imageVersion`. Same formats and limits as recipe covers.",
    response: anyObject,
  }),
  collections.put("/api/v1/collections/:id/cover/position", "Set which part of the collection's own cover shows", "session", {
    description: "Owner only. In percent, for the places that crop the picture; 404 while the collection has no cover of its own. A new cover is centred again.",
    body: picturePositionSchema,
    response: anyObject,
  }),
  collections.delete("/api/v1/collections/:id/cover", "Remove the collection's own cover picture", "session", { description: "Owner only. The first recipe's picture shows again.", response: anyObject }),
  collections.put("/api/v1/collections/:id/recipes/:recipeId", "Add a recipe to a collection", "session", { response: anyObject }),
  collections.delete("/api/v1/collections/:id/recipes/:recipeId", "Remove a recipe from a collection", "session"),
  collections.put("/api/v1/collections/:id/order", "Order the recipes of a collection", "session", { body: collectionOrderSchema, response: anyObject }),
  collections.put("/api/v1/collections/:id/save", "Save someone else's public collection", "session", { response: anyObject }),
  collections.delete("/api/v1/collections/:id/save", "Remove a saved collection", "session"),
  household.get("/api/v1/household", "Get your household", "session", { response: householdAnswer }),
  household.post("/api/v1/household", "Create a household", "session", { body: createHouseholdSchema, response: householdAnswer, status: 201 }),
  household.patch("/api/v1/household", "Change the household (manager)", "session", { body: updateHouseholdSchema, response: householdAnswer }),
  household.post("/api/v1/household/leave", "Leave the household", "session", { status: 204 }),
  household.delete("/api/v1/household/members/:userId", "Remove a member (manager)", "session", { response: householdAnswer }),
  household.post("/api/v1/household/manager", "Hand the manager role to a member", "session", { body: handOverSchema, response: householdAnswer }),
  household.get("/api/v1/household/invitees", "Search people to invite (manager)", "session", {
    rateLimited: true,
    description:
      "At least 2 characters (a leading @ is dropped), any case: usernames that start with the query and names that contain it, never emails. Exact username first, then username prefixes, then names, alphabetical within each; at most 8. Banned and deleted accounts are left out. Rate limited per manager (60 a minute).",
    query: householdInviteeSearchSchema,
    response: householdInvitees,
  }),
  household.get("/api/v1/household/invites", "List the open invites (manager)", "session", { response: householdInvites }),
  household.post("/api/v1/household/invites", "Invite someone (manager)", "session", {
    rateLimited: true,
    description: "Send one of `userId`, `username` (exact, any case) or `email` to invite only that person, who is notified; none makes a link anyone can use once (not with an API key).",
    body: createHouseholdInviteSchema,
    bodyOptional: true,
    response: createdHouseholdInvite,
    status: 201,
  }),
  household.get("/api/v1/household/invites/received", "Invites addressed to you", "session", { response: anyObject }),
  household.get("/api/v1/household/invites/lookup", "Preview an invite by its link token", "session", { query: householdLinkSchema, response: anyObject }),
  household.post("/api/v1/household/invites/accept", "Accept an invite by its link token", "session", { body: acceptHouseholdLinkSchema, response: householdAnswer }),
  household.delete("/api/v1/household/invites/:id", "Revoke an invite (manager)", "session", { status: 204 }),
  household.post("/api/v1/household/invites/:id/accept", "Accept an invite addressed to you", "session", { body: acceptHouseholdInviteSchema, response: householdAnswer }),
  household.post("/api/v1/household/invites/:id/decline", "Decline an invite addressed to you", "session", { status: 204 }),
  community.get("/api/v1/users/:id/profile", "Public profile of a user", "optional", { query: profileQuerySchema, response: userProfileSchema }),
  community.get("/api/v1/users/by-username/:username/profile", "Public profile of a user by username", "optional", {
    description: "The username is matched in any case. A changed username is not redirected: the old one answers 404.",
    query: profileQuerySchema,
    response: userProfileSchema,
  }),
  community.get("/api/v1/users/username-available", "Check whether a username is free", "optional", {
    rateLimited: true,
    description: "For sign-up and profile forms. Signed in, your own username counts as available. Rate limited per address.",
    query: usernameAvailabilityQuerySchema,
    response: usernameAvailabilitySchema,
  }),
  images.get("/api/v1/images/collections/:id/cover", "Collection cover picture", "optional", { description: "For whoever may open the collection.", contentType: "image/*" }),
  images.get("/api/v1/images/collections/:id/cover-thumb", "Collection cover thumbnail", "optional", { contentType: "image/*" }),
  community.post("/api/v1/reports", "Report a recipe, collection or user", "session", { rateLimited: true, body: createReportSchema, response: anyObject, status: 201 }),
  community.get("/api/v1/shared/:token", "A recipe shared by link", "none", { rateLimited: true, description: "The share token is the secret; no login needed.", response: anyObject }),
  community.get("/api/v1/shared/:token/images/cover", "Cover image of a shared recipe", "none", { rateLimited: true, contentType: "image/*" }),
  community.get("/api/v1/shared/:token/images/cover-thumb", "Cover thumbnail of a shared recipe", "none", { rateLimited: true, contentType: "image/*" }),
  community.get("/api/v1/shared/:token/images/steps/:stepId", "Step picture of a shared recipe", "none", { rateLimited: true, contentType: "image/*" }),
];
