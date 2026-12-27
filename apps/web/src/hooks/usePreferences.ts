import type { Preferences } from "../api/me";
import { toast } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { updatePreferences } from "../api/me";
import { useAuth } from "../contexts/authContext";
import { apiErrorMessage } from "../utils/apiErrorMessage";

/** Visitors keep theirs on the device only */
export function usePreferences() {
  const { t } = useTranslation("settings");
  const { user, refresh } = useAuth();

  const save = async (patch: Preferences): Promise<void> => {
    if (!user) return;
    try {
      await updatePreferences(patch);
      await refresh();
    } catch (error) {
      console.error(error);
      toast.danger(apiErrorMessage(error, t("index.saveFailed")));
    }
  };

  return { user, save };
}
