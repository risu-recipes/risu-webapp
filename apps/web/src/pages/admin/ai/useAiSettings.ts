import type { AdminAi, AiProvider } from "@risu/shared/ai";
import type { AiDraft, ConnectionField } from "./aiDraft";
import { toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { saveAdminAi } from "@/api/ai";
import { refreshAi } from "@/hooks/useAi";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { draftOf, fieldOfError, settingsInput, withProvider } from "./aiDraft";

export type ConnectionErrors = Partial<Record<ConnectionField, string>>;

export function useAiSettings(saved: AdminAi, onSaved: (settings: AdminAi) => void) {
  const { t } = useTranslation("ai");
  const [start, setStart] = useState(saved);
  const [draft, setDraft] = useState(() => draftOf(saved));
  const [errors, setErrors] = useState<ConnectionErrors>({});
  const [isPending, setIsPending] = useState(false);

  // Saved or removed: start over from the server's answer
  if (start !== saved) {
    setStart(saved);
    setDraft(draftOf(saved));
    setErrors({});
  }

  const input = settingsInput(draft, saved.setup);

  const save = async () => {
    if (!input || isPending) return;
    setIsPending(true);
    try {
      onSaved(await saveAdminAi(input));
      refreshAi();
      toast.success(t(saved.setup ? "admin.saved" : "admin.turnedOn"));
    } catch (error) {
      console.error(error);
      const message = apiErrorMessage(error, t("admin.saveFailed"));
      const field = fieldOfError(error, draft.provider);
      if (field) setErrors({ [field]: message });
      else toast.danger(message);
    } finally {
      setIsPending(false);
    }
  };

  return {
    draft,
    update: (change: Partial<AiDraft>) => {
      setErrors({});
      setDraft((current) => ({ ...current, ...change }));
    },
    changeProvider: (provider: AiProvider) => {
      setErrors({});
      setDraft((current) => withProvider(current, provider, saved.setup));
    },
    /** False while a field is missing */
    isComplete: input !== null,
    isDirty: JSON.stringify(draft) !== JSON.stringify(draftOf(saved)),
    isPending,
    errors,
    save,
  };
}
