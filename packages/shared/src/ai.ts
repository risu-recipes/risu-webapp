import type { ImportedRecipeResult, RecipeInput, RecipeSummary } from "./recipe";
import { z } from "zod";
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

/** `POST /api/v1/ai/chat`, the field `chat` as JSON. The server keeps nothing, so each request brings the whole talk */
export const aiChatSchema = z
  .strictObject({
    /** Files belong to the last one, which may then be empty */
    messages: z.array(z.strictObject({ role: z.enum(["user", "assistant"]), text: z.string().trim().max(aiImportLimits.textLength) })).min(1).max(aiChatMessages),
    /** What the talk is about right now: a stored recipe or the last draft, with the changes so far */
    recipe: recipeInputSchema.optional(),
  })
  .refine(({ messages }) => messages.at(-1)?.role === "user", { path: ["messages"], message: "The last message must be from the user" });
export type AiChatInput = z.output<typeof aiChatSchema>;

/** Nothing is saved */
export interface AiChatAnswer {
  text: string;
  /** `isNew` false: `recipe` of the request with changes, its ids kept */
  recipe: { content: RecipeInput; isNew: boolean } | null;
  /** Of the person's library */
  found: RecipeSummary[];
}
