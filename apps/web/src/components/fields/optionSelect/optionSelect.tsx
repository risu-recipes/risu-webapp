import type { ReactNode } from "react";
import { Description, FieldError, Label, ListBox, Select } from "@heroui/react";

interface OptionSelectProps<Id extends string> {
  label: string;
  options: { id: Id; label: string; icon?: ReactNode }[];
  /** Null while nothing is chosen, which shows `placeholder` */
  value: Id | null;
  onChange: (id: Id) => void;
  placeholder?: string;
  description?: string;
  /** Also marks the field invalid */
  error?: string;
  isDisabled?: boolean;
  className?: string;
}

export function OptionSelect<Id extends string>({ label, options, value, onChange, placeholder, description, error, isDisabled, className }: OptionSelectProps<Id>) {
  return (
    <Select fullWidth className={className} placeholder={placeholder} value={value} onChange={(key) => key !== null && onChange(String(key) as Id)} isInvalid={Boolean(error)} isDisabled={isDisabled}>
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
      {description && !error && <Description>{description}</Description>}
      {error && <FieldError>{error}</FieldError>}
    </Select>
  );
}
