import type { FC } from "react";
import type { BanDuration } from "./banDuration";
import { Button, Input, Label, TextField } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { OptionSelect } from "@/components/fields/optionSelect/optionSelect";
import { banDurations } from "./banDuration";

interface SuspendSheetProps {
  name: string;
  /** Admins may have made invites, which go with the suspension */
  isAdmin: boolean;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  isPending: boolean;
  /** Suspends and resolves with whether it worked: the sheet closes then, and stays open to try again after a failure */
  onSuspend: (duration: BanDuration, reason: string) => Promise<boolean>;
}

/** Suspends a user for a time with a reason they see; the sheet is the confirmation, with Cancel and a red Suspend. */
export const SuspendSheet: FC<SuspendSheetProps> = ({ name, isAdmin, isOpen, onOpenChange, isPending, onSuspend }) => {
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
        <OptionSelect
          label={t("userPage.duration")}
          options={banDurations.map((id) => ({ id, label: t(`userPage.durations.${id}`) }))}
          value={duration}
          onChange={setDuration}
        />
        <div className="flex flex-col gap-1.5">
          <TextField fullWidth value={reason} onChange={setReason}>
            <Label>{t("userPage.reason")}</Label>
            <Input maxLength={200} />
          </TextField>
          <p className="hint">{t("userPage.suspendHint", { name })}</p>
        </div>
        {isAdmin && <p>{t("userPage.suspendInvites", { name })}</p>}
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
