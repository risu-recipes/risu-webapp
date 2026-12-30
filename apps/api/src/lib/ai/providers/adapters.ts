import type { AiProvider } from "@risu/shared/ai";
import type { ProviderAdapter } from "./provider";
import { anthropic } from "./anthropic";
import { custom } from "./custom";
import { gemini } from "./gemini";
import { openAi } from "./openai";

export const adapters: Record<AiProvider, ProviderAdapter> = { openai: openAi, anthropic, gemini, custom };
