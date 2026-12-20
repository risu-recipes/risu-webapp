import type { NotificationChannels, NotificationKind, NotificationPreferences } from "@risu/shared/notification";
import { notificationKinds } from "@risu/shared/notification";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getNotificationPreferences, patchNotificationPreferences } from "../../../api/notifications";
import { useAsync } from "../../../hooks/useAsync";
import { useToastAction } from "../../../hooks/useToastAction";

/** The kinds that apply to the user, in the order they are shown */
export function applicableKinds(preferences: NotificationPreferences): NotificationKind[] {
  return notificationKinds.filter((kind) => preferences.kinds[kind] !== undefined);
}

/** The notification channels per kind, saved with each switch. */
export function useNotificationPreferences() {
  const { t } = useTranslation("notifications");
  const { data, error, retry } = useAsync(getNotificationPreferences);
  const [saved, setSaved] = useState<NotificationPreferences | null>(null);
  const { isPending, run } = useToastAction();
  const preferences = saved ?? data;

  return {
    preferences,
    error,
    retry,
    isPending,
    toggle: async (kind: NotificationKind, channel: keyof NotificationChannels, value: boolean) => {
      await run(async () => setSaved(await patchNotificationPreferences({ [kind]: { [channel]: value } })), { failure: t("settings.saveFailed") });
    },
    /** One request that turns the email off for every kind that applies */
    turnOffAllEmail: async () => {
      if (!preferences) return;
      const patch = Object.fromEntries(applicableKinds(preferences).map((kind) => [kind, { email: false }]));
      await run(async () => setSaved(await patchNotificationPreferences(patch)), { failure: t("settings.saveFailed") });
    },
  };
}
