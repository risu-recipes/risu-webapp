import type { FC, KeyboardEvent } from "react";
import { ComboBox, Input, Label, ListBox, useFilter } from "@heroui/react";
import { useRef } from "react";
import { unitSuggestions } from "../../../utils/units/unitSuggestions";

interface UnitInputProps {
  value: string;
  onChange: (unit: string) => void;
  label: string;
  /** Shows the label above the field instead of only naming it */
  isLabelShown?: boolean;
  placeholder: string;
  className?: string;
  /** Called for keys pressed while the list is closed (an open list takes Enter to pick a unit) */
  onKeyDown?: (e: KeyboardEvent) => void;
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
export const UnitInput: FC<UnitInputProps> = ({ value, onChange, label, isLabelShown, placeholder, className, onKeyDown }) => {
  const { contains, startsWith } = useFilter({ sensitivity: "base" });
  const units = matchingUnits(unitSuggestions(), value.trim(), startsWith, contains);
  // Enter picks a unit while the list is open; only with it closed does Enter move on to the next row
  const isOpenRef = useRef(false);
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
      onOpenChange={(open) => {
        isOpenRef.current = open;
      }}
    >
      {isLabelShown && <Label>{label}</Label>}
      <ComboBox.InputGroup>
        <Input
          placeholder={placeholder}
          onKeyDown={(e) => {
            if (!isOpenRef.current) onKeyDown?.(e);
          }}
        />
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
