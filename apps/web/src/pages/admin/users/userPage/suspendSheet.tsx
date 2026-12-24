import type { FC } from "react";
import type { BanDuration } from "../../../../utils/admin/banDuration";
import { Button, Input, Label, ListBox, Select, TextField } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";
import { banDurations } from "../../../../utils/admin/banDuration";

interface SuspendSheetProps {
  name: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  isPending: boolean;
  /** Suspends and resolves with whether it worked: the sheet closes then, and stays open to try again after a failure */
  onSuspend: (duration: BanDuration, reason: string) => Promise<boolean>;
}

/** Suspends a user for a time with a reason they see; the sheet is the confirmation, with Cancel and a red Suspend. */
export const SuspendSheet: FC<SuspendSheetProps> = ({ name, isOpen, onOpenChange, isPending, onSuspend }) => {
  const { t } = useTranslation("admin");
  const [duration, setDuration] = useState<BanDuration>("week");
  const [reason, setReason] = useState("");

  const suspend = async () => {
    if (!(await onSuspend(duration, reason))) return;
    onOpenChange(false);
    // The next suspension (after this one is lifted) starts fresh
    setDuration("week");
    setReason("");
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("userPage.suspend", { name })}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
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
        <div className="flex flex-col gap-1.5">
          <TextField fullWidth value={reason} onChange={setReason}>
            <Label>{t("userPage.reason")}</Label>
            <Input maxLength={200} />
          </TextField>
          <p className="hint">{t("userPage.suspendHint", { name })}</p>
        </div>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer className="footer-split">
        <ResponsiveDialog.Cancel onPress={() => onOpenChange(false)} />
        <Button variant="danger" isPending={isPending} onPress={() => void suspend()}>
          {t("userPage.banConfirm")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
