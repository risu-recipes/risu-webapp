import type { AiSuggestedAction } from "./aiActions";
import type { DiscoverRecipe } from "./community";
import type { ImportedRecipeResult, RecipeInput, RecipeSummary } from "./recipe";
import { z } from "zod";
import { aiActionFactsSchema } from "./aiActions";
import { calendarDateSchema, maxSlots } from "./mealPlan";
import { recipeInputSchema } from "./recipe";
import { idSchema } from "./schemaParts";

/** `custom` is an own address that speaks the OpenAI format, such as Ollama */
export const aiProviders = ["openai", "anthropic", "gemini", "custom"] as const;
export type AiProvider = (typeof aiProviders)[number];

export const aiProviderNames: Record<Exclude<AiProvider, "custom">, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Google Gemini",
};

export const aiAccessModes = ["everyone", "selected"] as const;
export type AiAccess = (typeof aiAccessModes)[number];

/** Requests per person and month */
export const aiMonthlyLimit = { default: 100, max: 10_000 } as const;

/** The server refuses more; the web app shrinks photos before sending them */
export const aiImportLimits = { files: 10, totalMb: 20, textLength: 20_000 } as const;

const connectionFields = {
  provider: z.enum(aiProviders),
  /** Left out: the stored key, only for the provider and address it was entered for */
  apiKey: z.string().trim().min(1).max(500).optional(),
  /** Only for `custom` */
  address: z.string().trim().min(1).max(500).optional(),
};

const hasAddress = (input: { provider: AiProvider; address?: string }) => input.provider !== "custom" || input.address !== undefined;
const addressMissing = { path: ["address"], message: "Enter the address" };

/** `POST /api/v1/admin/ai/models` */
export const aiConnectionSchema = z.strictObject(connectionFields).refine(hasAddress, addressMissing);
export type AiConnectionInput = z.output<typeof aiConnectionSchema>;

/** `PUT /api/v1/admin/ai` */
export const aiSettingsSchema = z
  .strictObject({
    ...connectionFields,
    model: z.string().trim().min(1).max(200),
    enabled: z.boolean(),
    access: z.enum(aiAccessModes).default("everyone"),
    /** Who may use it with access `selected` */
    userIds: z.array(idSchema).max(1000).default([]),
    monthlyLimit: z.number().int().min(1).max(aiMonthlyLimit.max).default(aiMonthlyLimit.default),
  })
  .refine(hasAddress, addressMissing);
export type AiSettingsInput = z.output<typeof aiSettingsSchema>;

export interface AiModel {
  id: string;
  name: string;
}

export interface AiPerson {
  id: string;
  name: string;
}

export interface AdminAi {
  /** Null until a provider was set up */
  setup: {
    provider: AiProvider;
    /** The key itself is never sent */
    hasKey: boolean;
    address: string | null;
    model: string;
    readsImages: boolean;
    enabled: boolean;
  } | null;
  access: AiAccess;
  people: AiPerson[];
  monthlyLimit: number;
  /** This month, most requests first */
  usage: (AiPerson & { requests: number })[];
}

/** `GET /api/v1/ai`: what the signed-in person can do with AI */
export type AiAvailability =
  | { available: false } |
  {
    available: true;
    provider: AiProvider;
    readsImages: boolean;
    readsPdf: boolean;
    monthlyLimit: number;
    /** Requests this month */
    used: number;
  };

/** What the source did not say, so the AI estimated it */
export const aiEstimates = ["times", "servings", "amounts"] as const;
export type AiEstimate = (typeof aiEstimates)[number];

/** Nothing is saved. Without a recipe, `reason` is the AI's explanation in the person's language */
export type AiImportResult = (ImportedRecipeResult & { estimated: AiEstimate[] }) | { recipe: null; reason: string };

/** Messages the AI gets to see of a longer chat */
export const aiChatMessages = 30;
/** Of the recipes and changes that came up earlier in it */
export const aiChatMemory = 20;

const chatMessage = z.strictObject({ role: z.enum(["user", "assistant"]), text: z.string().trim().max(aiImportLimits.textLength) });

/** `POST /api/v1/ai/chat`, the field `chat` as JSON. The server keeps nothing, so each request brings the whole talk */
export const aiChatSchema = z
  .strictObject({
    /** Files belong to the last one, which may then be empty */
    messages: z.array(chatMessage).min(1).max(aiChatMessages),
    /** What the talk is about right now: a stored recipe or the last draft, with the changes so far */
    recipe: recipeInputSchema.optional(),
    /** The stored recipe that `recipe` is */
    recipeId: idSchema.optional(),
    /** Recipes the person was shown, so "plan the second one" needs no new search */
    shownRecipeIds: z.array(idSchema).max(aiChatMemory).default([]),
    /** Changes suggested so far, oldest first */
    actions: z.array(z.strictObject({ facts: aiActionFactsSchema, isDone: z.boolean() })).max(aiChatMemory).default([]),
  })
  .refine(({ messages }) => messages.at(-1)?.role === "user", { path: ["messages"], message: "The last message must be from the user" });
export type AiChatInput = z.output<typeof aiChatSchema>;

/** Nothing is saved or changed */
export interface AiChatAnswer {
  text: string;
  /** `isNew` false: `recipe` of the request with changes, its ids kept */
  recipe: { content: RecipeInput; isNew: boolean } | null;
  /** Of the person's library */
  found: RecipeSummary[];
  /** Suggested changes, each for `POST /api/v1/ai/actions` once the person agrees */
  actions: AiSuggestedAction[];
}

/** From the plan's today on */
export const aiPlanDays = 14;
/** The pick of a meal and what else would fit */
export const aiPlanOptions = 3;

/** `POST /api/v1/ai/plan` */
export const aiPlanSchema = z
  .strictObject({
    days: z.number().int().min(1).max(aiPlanDays),
    slotIds: z.array(idSchema).min(1).max(maxSlots),
    /** Off: only what everyone in the plan needs still counts */
    followRules: z.boolean(),
    /** For all rules, whatever they say themselves */
    includeDiscover: z.boolean(),
    /** Also new meals for slots that hold something */
    fromScratch: z.boolean(),
    /** The talk about this plan. Wishes are optional, so it or its last text may be empty */
    messages: z.array(chatMessage).max(aiChatMessages).default([]),
    /** The suggestion as shown, to change something in it */
    current: z
      .array(z.strictObject({ date: calendarDateSchema, slotId: idSchema, recipeId: idSchema, serverKey: z.string().min(1).max(100).optional() }))
      .max(aiPlanDays * maxSlots)
      .default([]),
  })
  .refine(({ messages }) => messages.length === 0 || messages.at(-1)?.role === "user", { path: ["messages"], message: "The last message must be from the user" });
export type AiPlanInput = z.output<typeof aiPlanSchema>;

export interface AiPlanMeal {
  date: string;
  slotId: string;
  /** The best first, then what to swap it for */
  options: DiscoverRecipe[];
  /** What the slot holds now */
  replaces: { entryId: string; title: string } | null;
}

/** Nothing is planned yet, see `addMealsSchema` */
export interface AiPlanAnswer {
  text: string;
  /** In date and slot order */
  meals: AiPlanMeal[];
  /** Chosen slots without a suggestion */
  unfilled: number;
}
