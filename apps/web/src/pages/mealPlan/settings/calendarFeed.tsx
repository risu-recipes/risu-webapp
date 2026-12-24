import type { FC } from "react";
import { Button, Card, Switch, useOverlayState } from "@heroui/react";
import { Copy, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/confirmDialog/confirmDialog";
import { RowsLoading } from "../../../components/loading/rowsLoading";
import { MenuSheet } from "../../../components/menuSheet/menuSheet";
import { SectionError } from "../../../components/sectionError/sectionError";
import { copyText } from "../../../utils/clipboard";
import { useCalendarFeed } from "./useCalendarFeed";

type Question = "confirmOff" | "confirmRenew";

/** The secret iCal link of the plan: a switch turns it on and off, a button copies it, and the ⋯ renews it. What stops the link in use asks first. */
export const CalendarFeed: FC = () => {
  const { t } = useTranslation("mealPlan");
  const { feed, isLoading, retry, isPending, turnOn, renew, turnOff } = useCalendarFeed();
  // The question stays while its dialog closes
  const [question, setQuestion] = useState<Question>("confirmOff");
  const dialog = useOverlayState();

  if (isLoading) return <RowsLoading count={1} trailing="button" />;
  if (!feed) {
    return <SectionError message={t("settings.feed.loadFailed")} onRetry={retry} />;
  }

  const { url } = feed;
  const ask = (next: Question) => {
    setQuestion(next);
    dialog.open();
  };
  return (
    <Card>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="row-title text-foreground">{t("settings.feed.title")}</p>
          <p className="hint">{t("settings.feed.hint")}</p>
        </div>
        {url && (
          <MenuSheet
            label={t("settings.feed.more")}
            title={t("settings.feed.title")}
            size="sm"
            items={[{ id: "renew", title: t("settings.feed.renew"), icon: <RefreshCw />, isDisabled: isPending, onPress: () => ask("confirmRenew") }]}
          />
        )}
        <Switch aria-label={t("settings.feed.title")} isSelected={feed.enabled} isDisabled={isPending} onChange={(isOn) => isOn ? void turnOn() : ask("confirmOff")}>
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
          </Switch.Content>
        </Switch>
      </div>
      {url ? (
        <Button fullWidth variant="secondary" onPress={() => void copyText(url, { success: t("settings.feed.copied"), failure: t("settings.feed.copyFailed") })}>
          <Copy />
          {t("settings.feed.copy")}
        </Button>
      ) : feed.enabled && (
        <>
          <p className="hint">{t("settings.feed.lost")}</p>
          <Button fullWidth variant="secondary" isPending={isPending} onPress={() => ask("confirmRenew")}>
            {t("settings.feed.renew")}
          </Button>
        </>
      )}
      <ConfirmDialog
        isOpen={dialog.isOpen}
        onClose={dialog.close}
        title={t(`settings.feed.${question}.title`)}
        confirmLabel={t(`settings.feed.${question}.confirm`)}
        status="warning"
        onConfirm={() => {
          dialog.close();
          void (question === "confirmOff" ? turnOff() : renew());
        }}
      >
        <p>{t(`settings.feed.${question}.text`)}</p>
      </ConfirmDialog>
    </Card>
  );
};
