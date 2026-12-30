import type { AdminAi, AiAccess, AiConnectionInput, AiPerson, AiProvider, AiSettingsInput } from "@risu/shared/ai";
import { isApiRequestError } from "@/api/client";

export interface AiDraft {
  enabled: boolean;
  provider: AiProvider;
  /** Empty keeps the stored one */
  apiKey: string;
  address: string;
  /** Empty while none is chosen */
  model: string;
  access: AiAccess;
  people: AiPerson[];
  monthlyLimit: number;
}

type Setup = AdminAi["setup"];

export function draftOf({ setup, access, people, monthlyLimit }: AdminAi): AiDraft {
  return {
    // Setting it up turns it on
    enabled: setup?.enabled ?? true,
    provider: setup?.provider ?? "openai",
    apiKey: "",
    address: setup?.address ?? "",
    model: setup?.model ?? "",
    access,
    people,
    monthlyLimit,
  };
}

/** Another provider starts empty; the saved one gets its saved fields back */
export function withProvider(draft: AiDraft, provider: AiProvider, saved: Setup): AiDraft {
  const isSaved = saved?.provider === provider;
  return { ...draft, provider, apiKey: "", address: (isSaved && saved.address) || "", model: isSaved ? saved.model : "" };
}

/** Whether the server can use the stored key for this draft */
export const hasStoredKey = ({ provider, address }: Pick<AiDraft, "provider" | "address">, saved: Setup): boolean =>
  saved !== null && saved.hasKey && saved.provider === provider && (saved.address ?? "") === address.trim();

/** Null while something is missing to ask the provider */
export function connectionOf({ provider, apiKey, address }: Pick<AiDraft, "provider" | "apiKey" | "address">, saved: Setup): AiConnectionInput | null {
  const key = apiKey.trim();
  const isComplete = provider === "custom" ? address.trim() !== "" : key !== "" || hasStoredKey({ provider, address }, saved);
  if (!isComplete) return null;
  return { provider, ...(key && { apiKey: key }), ...(provider === "custom" && { address: address.trim() }) };
}

export function settingsInput(draft: AiDraft, saved: Setup): AiSettingsInput | null {
  const connection = connectionOf(draft, saved);
  if (!connection || !draft.model) return null;
  const { model, enabled, access, people, monthlyLimit } = draft;
  return { ...connection, model, enabled, access, userIds: people.map(({ id }) => id), monthlyLimit };
}

export type ConnectionField = "address" | "apiKey" | "model";

/** Undefined for a failure that no field can fix */
export function fieldOfError(error: unknown, provider: AiProvider): ConnectionField | undefined {
  if (!isApiRequestError(error)) return undefined;
  switch (error.code) {
    case "ai_key_refused":
      return "apiKey";
    case "ai_model_refused":
      return "model";
    case "invalid_url":
    case "blocked_target":
    case "ai_unreachable":
      return provider === "custom" ? "address" : undefined;
    default:
      return undefined;
  }
}
