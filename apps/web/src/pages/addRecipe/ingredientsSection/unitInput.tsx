import type { FC, Key, KeyboardEvent } from "react";
import { ComboBox, Label, ListBox, useFilter } from "@heroui/react";
import { ComboInput } from "./comboInput";
import { unitSuggestions } from "./unitSuggestions";
import { useAfterPick } from "./useAfterPick";

interface UnitInputProps {
  value: string;
  onChange: (unit: string) => void;
  label: string;
  /** Shows the label above the field; otherwise it only names the field for screen readers */
  isLabelShown?: boolean;
  placeholder: string;
  className?: string;
  /** Enter, unless the user arrowed into the list to pick a unit */
  onEnter?: (e: KeyboardEvent) => void;
  /** The caller must move focus on, which closes the list */
  onPicked?: () => void;
}

type Match = (text: string, query: string) => boolean;

/** Filtered and ordered here; the combo box must not filter */
const showAll = () => true;

/** Prefix matches first (so "g" lists g before mg and kg) */
export function matchingUnits(units: string[], query: string, startsWith: Match, contains: Match): string[] {
  if (!query) return units;
  const first = units.filter((unit) => startsWith(unit, query));
  return [...first, ...units.filter((unit) => !first.includes(unit) && contains(unit, query))];
}

/** Units stay free text */
export const UnitInput: FC<UnitInputProps> = ({ value, onChange, label, isLabelShown, placeholder, className, onEnter, onPicked }) => {
  const { contains, startsWith } = useFilter({ sensitivity: "base" });
  const { picked, inputProps } = useAfterPick(onPicked);
  const units = matchingUnits(unitSuggestions(), value.trim(), startsWith, contains);
  /** Otherwise the combo box would write the pick again into the next line, which reuses this field */
  const pickProps = onPicked && {
    selectedKey: null,
    onSelectionChange: (key: Key | null) => {
      if (key == null) return;
      onChange(String(key));
      picked();
    },
  };
  return (
    <ComboBox
      {...pickProps}
      aria-label={isLabelShown ? undefined : label}
      allowsCustomValue
      menuTrigger="focus"
      allowsEmptyCollection={false}
      className={className}
      inputValue={value}
      onInputChange={onChange}
      defaultFilter={showAll}
    >
      {isLabelShown && <Label>{label}</Label>}
      <ComboBox.InputGroup>
        <ComboInput {...inputProps} placeholder={placeholder} onEnter={onEnter} />
      </ComboBox.InputGroup>
      <ComboBox.Popover className="min-w-40">
        <ListBox>
          {units.map((unit) => (
            <ListBox.Item key={unit} id={unit} textValue={unit}>
              {unit}
            </ListBox.Item>
          ))}
        </ListBox>
      </ComboBox.Popover>
    </ComboBox>
  );
};
