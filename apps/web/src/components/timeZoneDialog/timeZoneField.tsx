import type { FC } from "react";
import { ComboBox, Label, ListBox } from "@heroui/react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { toLanguage } from "../../i18n/i18n";
import { matchesTimeZone, timeZoneOptions } from "../../utils/timeZones/timeZones";
import { TimeZoneInput } from "./timeZoneInput";

interface TimeZoneFieldProps {
  label: string;
  /** The zone set so far, listed even when the browser does not know it */
  current: string;
  value: string;
  onChange: (timeZone: string) => void;
}

/** Every time zone by its difference to GMT, to scroll through or to find by typing a city, a region or "GMT+1" */
export const TimeZoneField: FC<TimeZoneFieldProps> = ({ label, current, value, onChange }) => {
  const { t, i18n } = useTranslation("common");
  const language = toLanguage(i18n.language);
  const zones = useMemo(() => timeZoneOptions(current, language), [current, language]);
  const byLabel = useMemo(() => new Map(zones.map((zone) => [zone.label, zone])), [zones]);
  return (
    <ComboBox
      fullWidth
      menuTrigger="focus"
      allowsEmptyCollection
      selectedKey={value}
      onSelectionChange={(key) => key !== null && onChange(String(key))}
      // The combo box hands over the option's text, which is its label
      defaultFilter={(text, typed) => matchesTimeZone(byLabel.get(text)!, typed)}
    >
      <Label>{label}</Label>
      <ComboBox.InputGroup>
        <TimeZoneInput />
        <ComboBox.Trigger />
      </ComboBox.InputGroup>
      <ComboBox.Popover>
        <ListBox renderEmptyState={() => <p className="hint p-2">{t("timeZone.none")}</p>}>
          {zones.map((zone) => (
            <ListBox.Item key={zone.id} id={zone.id} textValue={zone.label}>
              {zone.label}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </ComboBox.Popover>
    </ComboBox>
  );
};
