import type { AdminAi, AiConnectionInput, AiModel } from "@risu/shared/ai";
import type { AiDraft } from "./aiDraft";
import { useCallback } from "react";
import { listAiModels } from "@/api/ai";
import { useAsync } from "@/hooks/useAsync";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { connectionOf } from "./aiDraft";

const noModels: AiModel[] = [];

/** The models of the provider, asked for as soon as the key or address is there */
export function useAiModels(draft: AiDraft, saved: AdminAi["setup"]) {
  const connection = connectionOf(draft, saved);
  // As text, so it only changes with its content
  const wanted = connection ? JSON.stringify(connection) : "";
  const asked = useDebouncedValue(wanted, 600, (value) => value === "");
  const load = useCallback(() => (asked ? listAiModels(JSON.parse(asked) as AiConnectionInput) : Promise.resolve(noModels)), [asked]);
  const { data, error, isLoading } = useAsync(load);
  const isCurrent = asked === wanted;
  return {
    models: (isCurrent && data) || noModels,
    isLoading: connection !== null && (isLoading || !isCurrent),
    error: isCurrent ? error : undefined,
    /** False while the key or address is missing */
    canAsk: connection !== null,
  };
}

export type AiModels = ReturnType<typeof useAiModels>;
