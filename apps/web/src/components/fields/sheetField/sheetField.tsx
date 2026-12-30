import type { FC } from "react";
import { Button } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { useId } from "react";

interface SheetFieldProps {
  label: string;
  /** Undefined shows the placeholder */
  value?: string;
  placeholder: string;
  hint?: string;
  onPress: () => void;
}

/** A field of a form whose value is chosen in a sheet */
export const SheetField: FC<SheetFieldProps> = ({ label, value, placeholder, hint, onPress }) => {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <span id={`${id}-label`} className="field-label">{label}</span>
      <Button variant="secondary" fullWidth className="h-auto min-h-10 justify-between py-2 text-start whitespace-normal" aria-labelledby={`${id}-label ${id}-value`} aria-describedby={hint ? `${id}-hint` : undefined} onPress={onPress}>
        <span id={`${id}-value`} className={value ? "" : "text-muted"}>{value ?? placeholder}</span>
        <ChevronRight className="list-chevron" aria-hidden />
      </Button>
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
};
