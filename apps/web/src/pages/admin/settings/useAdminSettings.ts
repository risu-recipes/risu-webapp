import type { AdminSettings, InstanceSettings } from "@risu/shared/instance";
import { maxInstanceNameLength } from "@risu/shared/instance";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { saveAdminSettings, sendTestEmail } from "@/api/admin";
import { useToastAction } from "@/hooks/useToastAction";
import { settingsPatch, validateInstanceName } from "./utils/settingsForm";

/** The draft of the instance settings with saving, discarding and the test email. */
export function useAdminSettings(saved: AdminSettings, onSaved: (settings: AdminSettings) => void) {
  const { t } = useTranslation("admin");
  const toInstance = ({ instanceName, defaultLanguage, registration, publicContent }: AdminSettings): InstanceSettings => ({
    instanceName,
    defaultLanguage,
    registration,
    publicContent,
  });
  const [draft, setDraft] = useState<InstanceSettings>(() => toInstance(saved));
  const [nameError, setNameError] = useState("");
  const { isPending, run } = useToastAction();
  const patch = settingsPatch(toInstance(saved), draft);

  return {
    draft,
    update: (change: Partial<InstanceSettings>) => setDraft((current) => ({ ...current, ...change })),
    isDirty: patch !== null,
    isPending,
    nameError,
    discard: () => {
      setDraft(toInstance(saved));
      setNameError("");
    },
    save: async () => {
      const found = validateInstanceName(draft.instanceName);
      setNameError(found && t(`settings.errors.${found}`, { max: maxInstanceNameLength }));
      if (found || !patch) return;
      await run(async () => {
        const result = await saveAdminSettings(patch);
        onSaved(result);
        setDraft(toInstance(result));
      }, { success: t("settings.saved"), failure: t("settings.saveFailed") });
    },
    sendTest: async () => {
      let sentTo = "";
      await run(async () => {
        sentTo = await sendTestEmail();
      }, { failure: t("settings.testFailed") });
      return sentTo;
    },
  };
}
