import type { FC, KeyboardEvent } from "react";
import { ComboBox, Label, ListBox, useFilter } from "@heroui/react";
import { unitSuggestions } from "../../../utils/units/unitSuggestions";
import { ComboInput } from "./comboInput";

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
export const UnitInput: FC<UnitInputProps> = ({ value, onChange, label, isLabelShown, placeholder, className, onEnter }) => {
  const { contains, startsWith } = useFilter({ sensitivity: "base" });
  const units = matchingUnits(unitSuggestions(), value.trim(), startsWith, contains);
  return (
    <ComboBox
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
        <ComboInput placeholder={placeholder} onEnter={onEnter} />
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
