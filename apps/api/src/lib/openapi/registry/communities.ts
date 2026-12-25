import type { AdminCommunities, AdminCommunity, CommunityAddress, CommunityName, CommunityPreview, CreatedCommunityInvite } from "@risu/shared/community";
import type { RouteOptions } from "../routeDoc";
import { communityReportSchema, createCommunityInviteSchema, createCommunitySchema, joinCommunitySchema } from "@risu/shared/community";
import { z } from "zod";
import { communityRecipeSchema, communityServerSchema } from "../communitySchemas";
import { tagged } from "../routeDoc";
import { answer, recipeSchema } from "../schemas";

const communities = tagged("Communities");

const feature = "communities.enabled";
const unreachable = "`502 server_unreachable` when its server does not answer, `502 server_needs_update` when it runs a version this one does not understand.";
const picture: RouteOptions = { feature, contentType: "image/*" };

const invite = z.object({ id: z.string(), label: z.string().describe("Who it is for"), expiresAt: z.iso.datetime() });

const adminCommunity = answer<AdminCommunity>()(
  "AdminCommunity",
  z.object({
    id: z.string(),
    name: z.string(),
    isAdmin: z.boolean().describe("Whether this server is the one that invites and removes members"),
    members: z
      .array(
        communityServerSchema.extend({
          origin: z.string(),
          joinedAt: z.iso.datetime(),
          isSelf: z.boolean(),
          isAdmin: z.boolean(),
          recipeCount: z.number().int().nullable().describe("null until its list was read once"),
          failingSince: z.iso.datetime().nullable().describe("Since when it does not answer; null while it does"),
          needsUpdate: z.boolean(),
        })
      )
      .describe("This server first, then by the day they joined"),
    invites: z.array(invite).describe("Open ones; always empty unless `isAdmin`"),
  })
);
const adminCommunities = answer<AdminCommunities>()("AdminCommunities", z.object({ items: z.array(adminCommunity), origin: z.string().describe("`server.public_url`") }));

/** Recipes of the other servers in the communities this one is in */
export const serverRoutes = [
  communities.get("/api/v1/communities", "The communities this server is in", "session", {
    feature,
    response: answer<{ items: CommunityName[] }>()("Communities", z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), servers: z.array(communityServerSchema).describe("The other servers in it") })) })),
  }),
  communities.get("/api/v1/communities/servers/:key/recipes/:id", "Get a recipe of another server", "session", {
    feature,
    description: `Asked from its server at that moment. Only recipes Discover lists. ${unreachable}`,
    response: communityRecipeSchema,
  }),
  communities.post("/api/v1/communities/servers/:key/recipes/:id/copy", "Copy a recipe of another server into your own", "session", {
    feature,
    description: `A private copy with its pictures, which stays when the original goes. ${unreachable}`,
    response: recipeSchema,
    status: 201,
  }),
  communities.post("/api/v1/communities/servers/:key/recipes/:id/report", "Report a recipe of another server", "session", {
    feature,
    rateLimited: true,
    description: `Goes to the admins of its server, with the name of this server but not yours. ${unreachable}`,
    body: communityReportSchema,
    status: 204,
  }),
  communities.get("/api/v1/communities/servers/:key/recipes/:id/images/cover", "Cover image of a recipe of another server", "session", { ...picture, description: "Passed on by this server, which keeps nothing." }),
  communities.get("/api/v1/communities/servers/:key/recipes/:id/images/cover-thumb", "Cover thumbnail of a recipe of another server", "session", picture),
  communities.get("/api/v1/communities/servers/:key/recipes/:id/images/steps/:stepId", "Step picture of a recipe of another server", "session", picture),
];

export const adminCommunityRoutes = [
  communities.get("/api/v1/admin/communities", "List communities with their servers", "admin", { feature, response: adminCommunities }),
  communities.post("/api/v1/admin/communities", "Create a community", "admin", { feature, description: "This server becomes its admin.", body: createCommunitySchema, response: adminCommunity, status: 201 }),
  communities.get("/api/v1/admin/communities/address", "Whether other servers can reach this one", "admin", {
    feature,
    rateLimited: true,
    description: "Asks this server at `server.public_url`. `unreachable` can also mean that only the server itself does not get there.",
    response: answer<CommunityAddress>()("CommunityAddress", z.object({ origin: z.string(), status: z.enum(["ok", "needs_https", "unreachable"]) })),
  }),
  communities.post("/api/v1/admin/communities/preview", "See what an invite leads to", "admin", {
    feature,
    rateLimited: true,
    body: joinCommunitySchema,
    response: answer<CommunityPreview>()("CommunityPreview", z.object({ name: z.string(), servers: z.array(z.object({ name: z.string(), origin: z.string(), isAdmin: z.boolean() })) })),
  }),
  communities.post("/api/v1/admin/communities/join", "Join a community with an invite link", "admin", { feature, rateLimited: true, body: joinCommunitySchema, response: adminCommunity, status: 201 }),
  communities.get("/api/v1/admin/communities/:id", "Get a community", "admin", { feature, response: adminCommunity }),
  communities.post("/api/v1/admin/communities/:id/invites", "Invite a server", "admin", {
    feature,
    description: "Only on the admin server. The link works once; it is only in this answer.",
    body: createCommunityInviteSchema,
    response: answer<CreatedCommunityInvite>()("CreatedCommunityInvite", z.object({ invite, link: z.string() })),
    status: 201,
  }),
  communities.delete("/api/v1/admin/communities/:id/invites/:inviteId", "Take back an invite of a server", "admin", { feature }),
  communities.post("/api/v1/admin/communities/:id/servers/:key/make-admin", "Hand a community to another server", "admin", { feature, description: "Only on the admin server; the other one has to answer.", response: adminCommunity }),
  communities.delete("/api/v1/admin/communities/:id/servers/:key", "Remove a server from a community", "admin", { feature, description: "Only on the admin server.", response: adminCommunity }),
  communities.post("/api/v1/admin/communities/:id/leave", "Leave a community", "admin", {
    feature,
    description: "Its recipes are gone from Discover here, and this server's there. The admin server hands the role to the server that joined first, which has to answer.",
    status: 204,
  }),
];
