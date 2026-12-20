import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import type { BanDuration } from "../../../../utils/admin/banDuration";
import { Button, Input, Label, ListBox, Select, TextField } from "@heroui/react";
import { shownName } from "@risu/shared/user";
import { Ban } from "lucide-react";
import { useTranslation } from "react-i18next";
import { banDurations } from "../../../../utils/admin/banDuration";
import { formatDate } from "../../../../utils/admin/formatDate";
import { SheetSection } from "./sheetSection";

export interface BanDraft {
  duration: BanDuration;
  reason: string;
}

interface BanSectionProps {
  user: AdminUser;
  isPending: boolean;
  /** Kept by the sheet, so it survives the confirmation that replaces the sheet for a moment */
  draft: BanDraft;
  onDraftChange: (draft: BanDraft) => void;
  onAskBan: () => void;
  onUnban: () => void;
}

/** Suspends the user for a time with a reason, or lifts a running suspension. */
export const BanSection: FC<BanSectionProps> = ({ user, isPending, draft, onDraftChange, onAskBan, onUnban }) => {
  const { t } = useTranslation("admin");
  const name = shownName(user);

  return (
    <SheetSection icon={Ban} title={t("sheet.banTitle")} tone={user.banned ? "default" : "danger"}>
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
          <Select fullWidth value={draft.duration} onChange={(key) => key && onDraftChange({ ...draft, duration: String(key) as BanDuration })}>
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
          <TextField fullWidth value={draft.reason} onChange={(reason) => onDraftChange({ ...draft, reason })}>
            <Label>{t("sheet.reason", { name })}</Label>
            <Input maxLength={200} />
          </TextField>
          <Button variant="danger-soft" isDisabled={isPending} onPress={onAskBan}>
            {t("sheet.suspend", { name })}
          </Button>
        </>
      )}
    </SheetSection>
  );
};
