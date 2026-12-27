import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { discoverQuerySchema, discoverSortOf, maxRecipePageSize } from "@risu/shared/recipe";
import { createReportSchema } from "@risu/shared/report";
import { profileQuerySchema } from "@risu/shared/user";
import { z } from "zod";
import { listRecipes } from "../recipes/recipeList";
import { createReport } from "../reports/reports";
import { getUserProfile, getUserProfileByUsername } from "../users/profile";
import { defineTool, idInput, toolResult } from "./defineTool";

const pageSize = z.number().int().min(1).max(maxRecipePageSize).default(25);

const discoverInput = discoverQuerySchema.pick({ sort: true, page: true, language: true }).extend({
  q: z.string().trim().min(1).max(100).optional().describe("Search text: matches title, description, ingredients and category names; the last word also matches as a prefix"),
  totalTimeUnder: discoverQuerySchema.shape.totalTimeUnder.describe("Only recipes that take less than this many seconds in total (1800 is half an hour); ones without a time are left out"),
  difficulty: discoverQuerySchema.shape.difficulty.describe("Only recipes of this level; ones without a difficulty are left out"),
  pageSize,
  category: z.string().min(1).optional().describe("Only recipes in this category; ids come from list_categories"),
  label: z.string().min(1).optional().describe("Only recipes you put this label on; ids come from list_labels"),
});
const profileInput = profileQuerySchema
  .pick({ sort: true, page: true })
  .extend({
    userId: idInput("The id of the user, for example a recipe's owner.id").optional(),
    username: z.string().min(1).max(100).optional().describe("Or the username, for example a recipe's owner.username (any case)"),
    pageSize,
  })
  .refine((input) => (input.userId === undefined) !== (input.username === undefined), "Send either userId or username");
const reportInput = createReportSchema.extend({
  targetType: createReportSchema.shape.targetType.describe("What is reported: a recipe, a collection or a user"),
  targetId: createReportSchema.shape.targetId.describe("The id of the recipe, collection or user"),
  reason: createReportSchema.shape.reason.describe("Why it is reported"),
  note: createReportSchema.shape.note.describe("Optional details for the admins"),
});

/** What everyone on this instance shares: Discover, public profiles and reports */
export function registerCommunityTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "discover",
    {
      title: "Discover public recipes",
      description: "Lists the public recipes of everyone else on this instance (your own are in list_recipes), as the Discover screen does: the best rated first, or the best match first with a search text, unless you choose a sort. Filter by search text, language, category, label, total time or difficulty. Public collections come from list_public_collections.",
      scope: "recipes:read",
      input: discoverInput,
      readOnly: true,
    },
    (input) => {
      const query = discoverQuerySchema.parse(input);
      const page = listRecipes(ctx, user, { ...query, sort: discoverSortOf(query), scope: "public" }, { othersOnly: true });
      return toolResult(`${page.total} public recipes, page ${page.page}`, { ...page });
    }
  );

  defineTool(
    server,
    caller,
    "get_user_profile",
    {
      title: "Get a user's public profile",
      description: "Returns what a user chose to make public: username, name, bio, avatar and their public recipes. Look the user up by id or by username.",
      scope: "recipes:read",
      input: profileInput,
      readOnly: true,
    },
    ({ userId, username, ...query }) => {
      const parsed = profileQuerySchema.parse(query);
      const profile = username === undefined ? getUserProfile(ctx, user, userId ?? "", parsed) : getUserProfileByUsername(ctx, user, username, parsed);
      return toolResult(`Profile of ${profile.displayName} with ${profile.publicRecipeCount} public recipes`, { ...profile });
    }
  );

  defineTool(
    server,
    caller,
    "report_content",
    {
      title: "Report content to the admins",
      description: "Reports a public recipe, a public collection or a user to the admins of this instance, for spam, offensive content or copyright. The owner does not learn who reported. Only use it when the user asks to.",
      scope: "recipes:write",
      input: reportInput,
      readOnly: false,
    },
    (input) => {
      const report = createReport(ctx, user, input);
      return toolResult(`Reported the ${input.targetType} to the admins`, { ...report });
    }
  );
}
