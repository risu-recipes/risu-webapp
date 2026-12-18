import type { FC, Key } from "react";
import { Button, Label, ListBox, Select } from "@heroui/react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { timeZoneOptions } from "../../../utils/household/timeZones";
import { useHouseholdActions } from "./useHouseholdActions";

interface TimeZoneDialogProps {
  timeZone: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}

/** Picks the household's time zone, which decides what "today" is for the shared meal plan. */
export const TimeZoneDialog: FC<TimeZoneDialogProps> = ({ timeZone, isOpen, onOpenChange, onChanged }) => {
  const { t } = useTranslation(["household", "common"]);
  const [value, setValue] = useState(timeZone);
  const zones = useMemo(() => timeZoneOptions(timeZone), [timeZone]);
  const { isPending, setTimeZone } = useHouseholdActions(onChanged);

  const save = async () => {
    if (value === timeZone || (await setTimeZone(value))) onOpenChange(false);
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("timeZone.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-2">
        <Select fullWidth value={value} onChange={(key: Key | null) => key !== null && setValue(String(key))}>
          <Label>{t("timeZone.label")}</Label>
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
        <p className="hint">{t("timeZone.hint")}</p>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button variant="tertiary" onPress={() => onOpenChange(false)}>
          {t("common:actions.cancel")}
        </Button>
        <Button variant="primary" isPending={isPending} onPress={() => void save()}>
          {t("rename.save")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
