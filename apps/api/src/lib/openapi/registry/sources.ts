import type { AdminSource, RecipeSource, SourcePreview } from "@risu/shared/source";
import type { RouteOptions } from "../routeDoc";
import { createSourceSchema, previewSourceSchema, sourceKinds, updateSourceSchema } from "@risu/shared/source";
import { z } from "zod";
import { communityRecipeSchema } from "../communitySchemas";
import { tagged } from "../routeDoc";
import { answer, recipeSchema } from "../schemas";

const sources = tagged("Recipe sources");

const picture: RouteOptions = { contentType: "image/*" };
const recipeSource = z.object({ key: z.string(), name: z.string() });
const problems = ["source_unreachable", "source_unreadable", "source_key_refused"] as const;
const failures = "`502 source_unreachable` when it does not answer, `502 source_unreadable` when it has no recipes in the expected format, `409 source_key_refused` when it does not accept the key.";

const adminSource = answer<AdminSource>()(
  "AdminSource",
  recipeSource.extend({
    kind: z.enum(sourceKinds),
    address: z.string().nullable().describe("null for TheMealDB"),
    isShown: z.boolean().describe("Whether Discover shows its recipes"),
    hasApiKey: z.boolean().describe("The key itself is never in an answer"),
    recipeCount: z.number().int(),
    languages: z.array(z.string()).describe("Most recipes first"),
    unmatchedCount: z.number().int().describe("Different ingredient names the food list does not know"),
    updatedAt: z.iso.datetime().nullable(),
    isUpdating: z.boolean(),
    problem: z.enum(problems).nullable().describe("Why the last update failed; null after a good one"),
  })
);

export const sourceRoutes = [
  sources.get("/api/v1/sources", "The recipe sources shown in Discover", "session", { response: answer<{ items: RecipeSource[] }>()("RecipeSources", z.object({ items: z.array(recipeSource) })) }),
  sources.get("/api/v1/sources/:key/recipes/:id", "Get a recipe of a source", "session", { description: "Kept on this server and updated once a day.", response: communityRecipeSchema }),
  sources.post("/api/v1/sources/:key/recipes/:id/copy", "Copy a recipe of a source into your own", "session", { description: "A private copy, with the pictures the source hands out at that moment.", response: recipeSchema, status: 201 }),
  sources.get("/api/v1/sources/:key/recipes/:id/images/cover", "Cover image of a recipe of a source", "session", { ...picture, description: "Passed on by this server, which keeps nothing." }),
  sources.get("/api/v1/sources/:key/recipes/:id/images/cover-thumb", "Cover thumbnail of a recipe of a source", "session", picture),
  sources.get("/api/v1/sources/:key/recipes/:id/images/steps/:stepId", "Step picture of a recipe of a source", "session", picture),
];

export const adminSourceRoutes = [
  sources.get("/api/v1/admin/sources", "List recipe sources", "admin", { response: answer<{ items: AdminSource[] }>()("AdminSources", z.object({ items: z.array(adminSource) })) }),
  sources.post("/api/v1/admin/sources", "Add a recipe source", "admin", { rateLimited: true, description: `Reads its recipes first, so the answer can take a while. \`409 source_exists\` for one that is there already. ${failures}`, body: createSourceSchema, response: adminSource, status: 201 }),
  sources.post("/api/v1/admin/sources/preview", "See what an address offers", "admin", {
    rateLimited: true,
    description: failures,
    body: previewSourceSchema,
    response: answer<SourcePreview>()("SourcePreview", z.object({ name: z.string(), recipeCount: z.number().int(), languages: z.array(z.string()), hasTimes: z.boolean(), hasServings: z.boolean() })),
  }),
  sources.get("/api/v1/admin/sources/:key", "Get a recipe source", "admin", { response: adminSource }),
  sources.patch("/api/v1/admin/sources/:key", "Change a recipe source", "admin", { rateLimited: true, description: "A new API key is tried in the background; `problem` tells when it does not work.", body: updateSourceSchema, response: adminSource }),
  sources.delete("/api/v1/admin/sources/:key", "Remove a recipe source", "admin", { description: "Its recipes are gone from Discover; copies people saved stay." }),
];
