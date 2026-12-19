import type { FC, Key } from "react";
import { Button, Label, ListBox, Select } from "@heroui/react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { timeZoneOptions } from "../../utils/household/timeZones";
import { ResponsiveDialog } from "../responsiveDialog/responsiveDialog";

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

/** A dialog to pick a time zone from the ones the browser knows (the household's and the personal meal plan's). */
export const TimeZoneDialog: FC<TimeZoneDialogProps> = ({ timeZone, isOpen, onOpenChange, title, label, hint, isPending, onSave }) => {
  const { t } = useTranslation("common");
  const [value, setValue] = useState(timeZone);
  const zones = useMemo(() => timeZoneOptions(timeZone), [timeZone]);

  const save = async () => {
    if (value === timeZone || (await onSave(value))) onOpenChange(false);
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={title}>
      <ResponsiveDialog.Body className="flex flex-col gap-2">
        <Select fullWidth value={value} onChange={(key: Key | null) => key !== null && setValue(String(key))}>
          <Label>{label}</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {zones.map((zone) => (
                <ListBox.Item key={zone} id={zone} textValue={zone}>
                  {zone}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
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
