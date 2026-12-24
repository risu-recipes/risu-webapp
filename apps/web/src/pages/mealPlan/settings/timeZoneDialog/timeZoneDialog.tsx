import type { FC } from "react";
import { Button } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { TimeZoneField } from "./timeZoneField";

interface TimeZoneDialogProps {
  timeZone: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  label: string;
  hint: string;
  isPending: boolean;
  /** Saves the picked zone; true when it worked, which closes the dialog */
  onSave: (timeZone: string) => Promise<boolean>;
}

/** A dialog to pick a time zone (the account's, which the meal plan runs on). */
export const TimeZoneDialog: FC<TimeZoneDialogProps> = ({ timeZone, isOpen, onOpenChange, title, label, hint, isPending, onSave }) => {
  const { t } = useTranslation("common");
  const [value, setValue] = useState(timeZone);

  const save = async () => {
    if (value === timeZone || (await onSave(value))) onOpenChange(false);
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={title}>
      <ResponsiveDialog.Body className="flex flex-col gap-2">
        <TimeZoneField label={label} current={timeZone} value={value} onChange={setValue} />
        <p className="hint">{hint}</p>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={() => onOpenChange(false)} />
        <Button variant="primary" isPending={isPending} onPress={() => void save()}>
          {t("actions.save")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
