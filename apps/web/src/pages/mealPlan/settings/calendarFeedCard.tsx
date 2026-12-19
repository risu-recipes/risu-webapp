import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { CalendarDays, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CopyField } from "../../../components/copyField/copyField";
import { SettingCardLoading } from "../../../components/loading/settingCardLoading";
import { useCalendarFeed } from "./useCalendarFeed";

/** The secret iCal link of the plan: turn it on, copy it, renew it (the old one stops working) or turn it off. */
export const CalendarFeedCard: FC = () => {
  const { t } = useTranslation("mealPlan");
  const { feed, isLoading, retry, isPending, turnOn, renew, turnOff } = useCalendarFeed();

  if (isLoading) return <SettingCardLoading variant="action" />;
  if (!feed) {
    return (
      <Card>
        <p className="hint">{t("settings.feed.loadFailed")}</p>
        <Button variant="secondary" onPress={retry}>
          {t("settings.feed.retry")}
        </Button>
      </Card>
    );
  }

  return (
    <Card>
      <p className="row-title flex items-center gap-2">
        <CalendarDays className="size-5" aria-hidden />
        {t("settings.feed.title")}
      </p>
      {feed.enabled && feed.url ? (
        <>
          <CopyField value={feed.url} label={t("settings.feed.link")} copyLabel={t("settings.feed.copy")} messages={{ success: t("settings.feed.copied"), failure: t("settings.feed.copyFailed") }} />
          <div className="flex gap-2">
            <Button variant="secondary" isPending={isPending} onPress={() => void renew()}>
              <RefreshCw />
              {t("settings.feed.renew")}
            </Button>
            <Button variant="danger-soft" isPending={isPending} onPress={() => void turnOff()}>
              {t("settings.feed.turnOff")}
            </Button>
          </div>
          <p className="hint">{t("settings.feed.hint")}</p>
        </>
      ) : feed.enabled ? (
        <>
          <p className="hint">{t("settings.feed.lost")}</p>
          <Button variant="primary" isPending={isPending} onPress={() => void renew()}>
            {t("settings.feed.renew")}
          </Button>
        </>
      ) : (
        <>
          <p className="hint">{t("settings.feed.off")}</p>
          <Button variant="primary" isPending={isPending} onPress={() => void turnOn()}>
            {t("settings.feed.turnOn")}
          </Button>
        </>
      )}
    </Card>
  );
};
