import type { ReactNode } from "react";
import { FieldError, Label, ListBox, Select } from "@heroui/react";

interface OptionSelectProps<Id extends string> {
  label: string;
  options: { id: Id; label: string; icon?: ReactNode }[];
  value: Id;
  onChange: (id: Id) => void;
  /** The message under the field, which also marks it as invalid */
  error?: string;
  isDisabled?: boolean;
  className?: string;
}

/** A labelled select: one of a few named options, of which one is always chosen. */
export function OptionSelect<Id extends string>({ label, options, value, onChange, error, isDisabled, className }: OptionSelectProps<Id>) {
  return (
    <Select fullWidth className={className} value={value} onChange={(key) => key !== null && onChange(String(key) as Id)} isInvalid={Boolean(error)} isDisabled={isDisabled}>
      <Label>{label}</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {options.map((option) => (
            <ListBox.Item key={option.id} id={option.id} textValue={option.label}>
              {option.icon}
              {option.label}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
      {error && <FieldError>{error}</FieldError>}
    </Select>
  );
}
