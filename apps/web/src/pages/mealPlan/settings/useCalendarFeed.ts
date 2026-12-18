import { useState } from "react";
import { useTranslation } from "react-i18next";
import { disableCalendarFeed, getCalendarFeed, renewCalendarFeed } from "../../../api/mealPlan";
import { useAsync } from "../../../hooks/useAsync";
import { useToastAction } from "../../../hooks/useToastAction";

/** The calendar feed link of the plan: its state, and turning it on, renewing it and turning it off */
export function useCalendarFeed() {
  const { t } = useTranslation("mealPlan");
  const [reloads, setReloads] = useState(0);
  const { data: feed, error, isLoading, retry } = useAsync(getCalendarFeed, reloads);
  const { isPending, run } = useToastAction();

  const change = async (action: () => Promise<unknown>, success: string) => {
    const done = await run(action, { success, failure: t("settings.feed.toast.failed") });
    if (done) setReloads((count) => count + 1);
  };

  return {
    feed,
    error,
    isLoading,
    retry,
    isPending,
    /** Turning on and renewing are the same call: it makes a new link and the old one stops working */
    turnOn: () => change(renewCalendarFeed, t("settings.feed.toast.on")),
    renew: () => change(renewCalendarFeed, t("settings.feed.toast.renewed")),
    turnOff: () => change(disableCalendarFeed, t("settings.feed.toast.off")),
  };
}
