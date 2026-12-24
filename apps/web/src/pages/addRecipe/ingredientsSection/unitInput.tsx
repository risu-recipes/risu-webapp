import type { FC, Key, KeyboardEvent } from "react";
import { ComboBox, Label, ListBox, useFilter } from "@heroui/react";
import { unitSuggestions } from "../../../utils/units/unitSuggestions";
import { ComboInput } from "./comboInput";
import { useAfterPick } from "./useAfterPick";

interface UnitInputProps {
  value: string;
  onChange: (unit: string) => void;
  label: string;
  /** Shows the label above the field instead of only naming it */
  isLabelShown?: boolean;
  placeholder: string;
  className?: string;
  /** Enter, unless the user arrowed into the list to pick a unit */
  onEnter?: (e: KeyboardEvent) => void;
  /** After a unit was picked from the list by tap or Enter: the caller has to move the focus on, which closes the list */
  onPicked?: () => void;
}

type Match = (text: string, query: string) => boolean;

/** The list is filtered and ordered here, so the combo box shows it as it is */
const showAll = () => true;

/** Units that contain the typed text, those starting with it first (so "g" lists g before mg and kg) */
export function matchingUnits(units: string[], query: string, startsWith: Match, contains: Match): string[] {
  if (!query) return units;
  const first = units.filter((unit) => startsWith(unit, query));
  return [...first, ...units.filter((unit) => !first.includes(unit) && contains(unit, query))];
}

/** A unit field that suggests the known units while it has focus; the units stay free text. */
export const UnitInput: FC<UnitInputProps> = ({ value, onChange, label, isLabelShown, placeholder, className, onEnter, onPicked }) => {
  const { contains, startsWith } = useFilter({ sensitivity: "base" });
  const { picked, inputProps } = useAfterPick(onPicked);
  const units = matchingUnits(unitSuggestions(), value.trim(), startsWith, contains);
  /** The combo box must not keep the pick: it would write it once more, into the next line, which has the same field */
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
