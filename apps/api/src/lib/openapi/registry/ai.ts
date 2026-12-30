import type { AdminAi, AiAvailability, AiChatAnswer, AiModel, AiPlanAnswer } from "@risu/shared/ai";
import { aiAccessModes, aiChatMessages, aiConnectionSchema, aiEstimates, aiImportLimits, aiPlanSchema, aiProviders, aiSettingsSchema } from "@risu/shared/ai";
import { aiActionSchema, aiSuggestedActionSchema } from "@risu/shared/aiActions";
import { importedRecipeSchema, recipeInputSchema } from "@risu/shared/recipe";
import { z } from "zod";
import { discoverRecipeSchema } from "../communitySchemas";
import { tagged } from "../routeDoc";
import { answer, named, recipeSummarySchema } from "../schemas";

const ai = tagged("AI");
const admin = tagged("Admin");

const person = { id: z.string(), name: z.string() };

const adminAi = answer<AdminAi>()(
  "AdminAi",
  z.object({
    setup: z
      .object({
        provider: z.enum(aiProviders),
        hasKey: z.boolean().describe("The key itself is never sent"),
        address: z.string().nullable(),
        model: z.string(),
        readsImages: z.boolean().describe("Whether the model could see the picture of the test question"),
        enabled: z.boolean(),
      })
      .nullable(),
    access: z.enum(aiAccessModes),
    people: z.array(z.object(person)).describe("Who may use it with access `selected`"),
    monthlyLimit: z.number().int(),
    usage: z.array(z.object({ ...person, requests: z.number().int() })).describe("This month, most requests first"),
  })
);

const availability = answer<AiAvailability>()(
  "AiAvailability",
  z.discriminatedUnion("available", [
    z.object({ available: z.literal(false) }),
    z.object({
      available: z.literal(true),
      provider: z.enum(aiProviders).describe("Who receives the texts and photos"),
      readsImages: z.boolean(),
      readsPdf: z.boolean(),
      monthlyLimit: z.number().int(),
      used: z.number().int().describe("Requests this month"),
    }),
  ])
);

const importResult = named(
  "AiImportResult",
  z.union([
    importedRecipeSchema.extend({ estimated: z.array(z.enum(aiEstimates)).describe("What the source did not say") }),
    z.object({ recipe: z.null(), reason: z.string().describe("Why there is no recipe, in the person's language") }),
  ])
);

const chatAnswer = answer<AiChatAnswer>()(
  "AiChatAnswer",
  z.object({
    text: z.string(),
    recipe: z
      .object({ content: recipeInputSchema, isNew: z.boolean().describe("False: the `recipe` of the request with changes, its ids kept") })
      .nullable(),
    found: z.array(recipeSummarySchema).describe("Of your library"),
    actions: z.array(aiSuggestedActionSchema).describe("Suggested changes to your shopping list, meal plan or cooking history. Send the `input` and `facts` of one to `POST /ai/actions` to make it"),
  })
);

const planAnswer = answer<AiPlanAnswer>()(
  "AiPlanAnswer",
  z.object({
    text: z.string(),
    meals: z.array(z.object({
      date: z.string(),
      slotId: z.string(),
      options: z.array(discoverRecipeSchema).describe("The best first, then what to swap it for"),
      replaces: z.object({ entryId: z.string(), title: z.string() }).nullable().describe("What the slot holds now"),
    })),
    unfilled: z.number().int().describe("Chosen slots without a suggestion"),
  })
);

export const aiRoutes = [
  ai.get("/api/v1/ai", "What you can do with AI here", "session", { response: availability }),
  ai.post("/api/v1/ai/import", "Turn photos, a PDF, a text, a link or an idea into a recipe", "session", {
    description: `The body is \`multipart/form-data\` with \`text\` and up to ${aiImportLimits.files} \`files\` (${aiImportLimits.totalMb} MB together). Nothing is saved: \`recipe\` has the format of the editor's JSON import. A link to a page with a readable recipe needs no AI and does not count. Everything else counts as one request, unless it fails. Errors: \`ai_unavailable\`, \`ai_limit_reached\`, \`ai_key_refused\`, \`ai_out_of_credit\`, \`ai_busy\`, \`ai_rate_limited\`, \`ai_provider_error\`, \`ai_unreachable\`, \`ai_model_refused\`, \`ai_failed\` and those of \`POST /recipes/import-url\`. Limited per user.`,
    body: "form",
    response: importResult,
    rateLimited: true,
  }),
  ai.post("/api/v1/ai/chat", "Talk about recipes, shopping and the meal plan", "session", {
    description: `The body is \`multipart/form-data\` with \`chat\` as JSON and up to ${aiImportLimits.files} \`files\` for the last message (${aiImportLimits.totalMb} MB together). \`chat\` has the \`messages\` so far (at most ${aiChatMessages}, each with \`role\` and \`text\`) and optionally the \`recipe\` it is about, its \`recipeId\`, the \`shownRecipeIds\` and the \`actions\` that came up. Nothing is saved or changed, not even the chat. Counts as one request, unless it fails, and fails like \`POST /ai/import\`. Limited per user.`,
    body: "form",
    response: chatAnswer,
    rateLimited: true,
  }),
  ai.post("/api/v1/ai/actions", "Make a change the AI suggested", "session", {
    description: "Takes one of the `actions` of `POST /ai/chat` as it came. Fails with `ai_action_outdated` when it would do something else than `facts` says by now, and like the MCP tool that `facts` names. Asks no AI and does not count as a request.",
    body: aiActionSchema,
  }),
  ai.post("/api/v1/ai/plan", "Suggest recipes for the meal plan", "session", {
    description: "Picks only from recipes everyone in the plan can see and that suit everyone. Nothing is planned: send the picks to `POST /meal-plan/meals`. Counts as one request, unless it fails, and fails like `POST /ai/import`, with `plan_nothing_to_fill` when all chosen meals are planned and with `plan_no_recipes` when no recipe suits them, or `plan_without_recipes` when there are none at all. Limited per user.",
    body: aiPlanSchema,
    response: planAnswer,
    rateLimited: true,
  }),
];

export const adminAiRoutes = [
  admin.get("/api/v1/admin/ai", "The AI provider, who may use it and how much", "admin", { response: adminAi }),
  admin.put("/api/v1/admin/ai", "Set up or change AI", "admin", {
    description: "A changed provider, key, address or model first has to answer a test question. Without `apiKey` the stored key stays, as long as provider and address do.",
    body: aiSettingsSchema,
    response: adminAi,
    rateLimited: true,
  }),
  admin.post("/api/v1/admin/ai/models", "List the models of an AI provider", "admin", {
    description: "Asks the provider with this key, or the stored one without `apiKey`. Nothing is saved.",
    body: aiConnectionSchema,
    response: z.object({ models: z.array(z.object({ id: z.string(), name: z.string() }) satisfies z.ZodType<AiModel>) }),
    rateLimited: true,
  }),
  admin.delete("/api/v1/admin/ai", "Turn AI off and forget the key", "admin"),
];
