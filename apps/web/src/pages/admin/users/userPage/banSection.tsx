import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import type { BanDuration } from "../../../../utils/admin/banDuration";
import { Button, Input, Label, ListBox, Select, TextField } from "@heroui/react";
import { shownName } from "@risu/shared/user";
import { Ban } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../../components/confirmDialog/confirmDialog";
import { banDurations } from "../../../../utils/admin/banDuration";
import { formatDate } from "../../../../utils/admin/formatDate";
import { UserSection } from "./userSection";

interface BanSectionProps {
  user: AdminUser;
  isPending: boolean;
  onBan: (duration: BanDuration, reason: string) => Promise<unknown>;
  onUnban: () => void;
}

/** Suspends the user for a time with a reason (after a confirmation over the page), or lifts a running suspension. */
export const BanSection: FC<BanSectionProps> = ({ user, isPending, onBan, onUnban }) => {
  const { t } = useTranslation("admin");
  const name = shownName(user);
  const [duration, setDuration] = useState<BanDuration>("week");
  const [reason, setReason] = useState("");
  const [isAsking, setIsAsking] = useState(false);

  return (
    <UserSection icon={Ban} title={t("userPage.banTitle")} tone={user.banned ? "default" : "danger"}>
      {user.banned ? (
        <>
          <p className="hint">
            {user.banExpires ? t("users.suspendedUntil", { date: formatDate(user.banExpires) }) : t("users.suspended")}
            {user.banReason && ` · ${t("userPage.banReason", { reason: user.banReason })}`}
          </p>
          <Button variant="secondary" isDisabled={isPending} onPress={onUnban}>
            {t("userPage.unban")}
          </Button>
        </>
      ) : (
        <>
          <Select fullWidth value={duration} onChange={(key) => key && setDuration(String(key) as BanDuration)}>
            <Label>{t("userPage.duration")}</Label>
            <Select.Trigger>
              <Select.Value />
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover>
              <ListBox>
                {banDurations.map((id) => (
                  <ListBox.Item key={id} id={id} textValue={t(`userPage.durations.${id}`)}>
                    {t(`userPage.durations.${id}`)}
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                ))}
              </ListBox>
            </Select.Popover>
          </Select>
          <TextField fullWidth value={reason} onChange={setReason}>
            <Label>{t("userPage.reason", { name })}</Label>
            <Input maxLength={200} />
          </TextField>
          <Button variant="danger-soft" isDisabled={isPending} onPress={() => setIsAsking(true)}>
            {t("userPage.suspend", { name })}
          </Button>
        </>
      )}
      <ConfirmDialog
        isOpen={isAsking}
        onClose={() => setIsAsking(false)}
        title={t("userPage.banConfirmTitle", { name })}
        confirmLabel={t("userPage.banConfirm")}
        isPending={isPending}
        onConfirm={async () => {
          await onBan(duration, reason);
          setIsAsking(false);
        }}
      >
        <p>{t("userPage.banConfirmText", { name })}</p>
      </ConfirmDialog>
    </UserSection>
  );
};
