import { z } from "zod";

/** Recipe sources: places outside Risu whose recipes an admin brings into Discover (docs/recipe-sources.md) */
export const sourceKinds = ["themealdb", "address"] as const;
export type SourceKind = (typeof sourceKinds)[number];

export type SourceProblem = "source_unreachable" | "source_unreadable" | "source_key_refused";

const sourceKeyPrefix = "source.";
export const theMealDbKey = `${sourceKeyPrefix}themealdb`;

/** Keys of servers never have a dot, so both can be stored and sent in the same field */
export const isSourceKey = (key: string): boolean => key.startsWith(sourceKeyPrefix);
/** `id` tells one address from another */
export const addressSourceKey = (id: string): string => `${sourceKeyPrefix}${id}`;

/** `GET /api/v1/sources`: those shown in Discover */
export interface RecipeSource {
  key: string;
  name: string;
}

export interface AdminSource extends RecipeSource {
  kind: SourceKind;
  /** Null for TheMealDB */
  address: string | null;
  /** Whether Discover shows its recipes */
  isShown: boolean;
  /** The key itself never leaves the server */
  hasApiKey: boolean;
  recipeCount: number;
  /** Language codes, most recipes first */
  languages: string[];
  /** Different ingredient names the food list does not know */
  unmatchedCount: number;
  /** ISO; null until its recipes were read once */
  updatedAt: string | null;
  isUpdating: boolean;
  /** Why the last update failed; null after a good one */
  problem: SourceProblem | null;
}

/** What an address offers, before it is added */
export interface SourcePreview {
  name: string;
  recipeCount: number;
  languages: string[];
  hasTimes: boolean;
  hasServings: boolean;
}

const apiKeySchema = z.string().trim().max(500);
const addressSchema = z.object({
  kind: z.literal("address"),
  address: z.url({ protocol: /^https?$/ }).max(500).refine((value) => {
    const { username, password } = new URL(value);
    return !username && !password;
  }, "Without a user name or password"),
  apiKey: apiKeySchema.default(""),
});

export const createSourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("themealdb"), apiKey: apiKeySchema.regex(/^\w+$/, "Letters and digits only") }),
  addressSchema,
]);
export type CreateSourceInput = z.output<typeof createSourceSchema>;

export const previewSourceSchema = addressSchema.omit({ kind: true });

/** `apiKey` empty removes it; left out keeps it */
export const updateSourceSchema = z.object({ isShown: z.boolean(), apiKey: apiKeySchema }).partial();
export type UpdateSourceInput = z.output<typeof updateSourceSchema>;
