import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import type { BanDuration } from "../../../../utils/admin/banDuration";
import { Button, Input, Label, ListBox, Select, TextField } from "@heroui/react";
import { Ban } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { banDurations } from "../../../../utils/admin/banDuration";
import { formatDate } from "../../../../utils/admin/formatDate";
import { shownName } from "../../../../utils/shownName";
import { SheetSection } from "./sheetSection";

interface BanSectionProps {
  user: AdminUser;
  isPending: boolean;
  onBan: (duration: BanDuration, reason: string) => void;
  onUnban: () => void;
}

/** Suspends the user for a time with a reason, or lifts a running suspension. */
export const BanSection: FC<BanSectionProps> = ({ user, isPending, onBan, onUnban }) => {
  const { t } = useTranslation("admin");
  const [duration, setDuration] = useState<BanDuration>("week");
  const [reason, setReason] = useState("");
  const name = shownName(user);

  return (
    <SheetSection icon={Ban} title={t("sheet.banTitle")}>
      {user.banned ? (
        <>
          <p className="hint">
            {user.banExpires ? t("users.suspendedUntil", { date: formatDate(user.banExpires) }) : t("users.suspended")}
            {user.banReason && ` · ${t("sheet.banReason", { reason: user.banReason })}`}
          </p>
          <Button variant="secondary" isDisabled={isPending} onPress={onUnban}>
            {t("sheet.unban")}
          </Button>
        </>
      ) : (
        <>
          <Select fullWidth value={duration} onChange={(key) => key && setDuration(String(key) as BanDuration)}>
            <Label>{t("sheet.duration")}</Label>
            <Select.Trigger>
              <Select.Value />
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover>
              <ListBox>
                {banDurations.map((id) => (
                  <ListBox.Item key={id} id={id} textValue={t(`sheet.durations.${id}`)}>
                    {t(`sheet.durations.${id}`)}
                    <ListBox.ItemIndicator />
                  </ListBox.Item>
                ))}
              </ListBox>
            </Select.Popover>
          </Select>
          <TextField fullWidth value={reason} onChange={setReason}>
            <Label>{t("sheet.reason", { name })}</Label>
            <Input maxLength={200} />
          </TextField>
          <Button variant="secondary" isDisabled={isPending} onPress={() => onBan(duration, reason)}>
            {t("sheet.suspend", { name })}
          </Button>
        </>
      )}
    </SheetSection>
  );
};
