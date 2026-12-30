import type { AiSettingsInput } from "@risu/shared/ai";
import type { AiRecipe } from "../lib/ai/import/aiRecipe";
import type { AiTransportDeps } from "../lib/ai/transport";

export interface AiCall {
  url: string;
  headers: Record<string, string>;
  body: any;
}

/** An OpenAI-like provider without network. Answers wait in `answers`; without one it sees the blue test picture */
export function createFakeAi() {
  const calls: AiCall[] = [];
  const answers: (() => Response | Promise<Response>)[] = [];
  const answered = (value: unknown) => Response.json({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(value) }] }] });
  const deps: AiTransportDeps = {
    lookup: async (host) => (host.endsWith(".lan") ? ["192.168.1.20"] : ["93.184.216.34"]),
    retryDelaysMs: [0, 0],
    fetch: async (url, { headers, body }) => {
      calls.push({ url, headers, body: body && JSON.parse(body) });
      return (answers.shift() ?? (() => answered({ color: "blue" })))();
    },
  };
  return {
    deps,
    calls,
    /** The next answer of the model */
    willAnswer: (value: unknown) => answers.push(() => answered(value)),
    willRespond: (response: () => Response | Promise<Response>) => answers.push(response),
  };
}
export type FakeAi = ReturnType<typeof createFakeAi>;

export const aiSettings = (overrides: Partial<AiSettingsInput> = {}) => ({ provider: "openai", apiKey: "sk-test-1", model: "gpt-6", enabled: true, ...overrides });

export function aiRecipe(overrides: Partial<AiRecipe> = {}): AiRecipe {
  return {
    title: "Leek soup",
    description: "",
    language: "en",
    servings: { amount: 4, unit: "servings" },
    prepMinutes: 15,
    cookMinutes: 30,
    difficulty: "easy",
    categories: [],
    ingredientGroups: [{ name: "", ingredients: [{ id: "leek", name: "Leek", amount: 2, unit: "", scales: true, note: "sliced" }, { id: "oil", name: "Oil", amount: 0, unit: "", scales: false, note: "" }] }],
    stepGroups: [{ name: "", steps: [{ text: "Fry the leek.", ingredientIds: ["leek", "oil", "gone"] }] }],
    note: "",
    source: "",
    ...overrides,
  };
}
