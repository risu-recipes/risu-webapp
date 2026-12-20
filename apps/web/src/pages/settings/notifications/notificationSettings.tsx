import type { NotificationChannels } from "@risu/shared/notification";
import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../../components/errorState/errorState";
import { SwitchRowsLoading } from "../../../components/loading/switchRowsLoading";
import { Notice } from "../../../components/notice/notice";
import { SubPage } from "../../../components/subPage/subPage";
import { ChannelSwitch } from "./channelSwitch";
import { applicableKinds, useNotificationPreferences } from "./useNotificationPreferences";

const CHANNELS: (keyof NotificationChannels)[] = ["inApp", "email"];

/** `/settings/notifications`: for each kind of notification, whether it shows in the app and whether it is mailed. */
export const NotificationSettings: FC = () => {
  const { t } = useTranslation("notifications");
  const { preferences, error, retry, isPending, toggle, turnOffAllEmail } = useNotificationPreferences();

  const isAnyEmailOn = preferences ? applicableKinds(preferences).some((kind) => preferences.kinds[kind]?.email) : false;

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("settings.title")} backTo="/settings">
      {!preferences ? (
        <>
          {CHANNELS.map((channel) => (
            <section key={channel} className="flex flex-col gap-2">
              <p className="section-label px-1">{t(`settings.channel.${channel}`)}</p>
              <SwitchRowsLoading />
            </section>
          ))}
        </>
      ) : (
        <>
          {!preferences.emailAvailable && (
            <Notice status="warning" title={t("settings.noEmailTitle")}>
              {t("settings.noEmailText")}
            </Notice>
          )}
          {CHANNELS.map((channel) => (
            <section key={channel} aria-label={t(`settings.channel.${channel}`)} className="flex flex-col gap-2">
              <p className="section-label px-1">{t(`settings.channel.${channel}`)}</p>
              <Card className="list-card">
                {applicableKinds(preferences).map((kind) => (
                  <ChannelSwitch
                    key={kind}
                    label={t(`settings.kind.${kind}`)}
                    description={t(`settings.kindText.${kind}`)}
                    isSelected={preferences.kinds[kind]?.[channel] ?? false}
                    isDisabled={isPending || (channel === "email" && !preferences.emailAvailable)}
                    onChange={(value) => void toggle(kind, channel, value)}
                  />
                ))}
              </Card>
              {channel === "email" && !preferences.emailAvailable && <p className="hint px-1">{t("settings.switchesDisabled")}</p>}
              {channel === "email" && (
                <Button variant="secondary" fullWidth isDisabled={isPending || !preferences.emailAvailable || !isAnyEmailOn} onPress={() => void turnOffAllEmail()}>
                  {t("settings.turnOffAllEmail")}
                </Button>
              )}
            </section>
          ))}
        </>
      )}
    </SubPage>
  );
};
