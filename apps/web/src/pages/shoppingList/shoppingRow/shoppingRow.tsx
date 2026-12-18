import type { FC } from "react";
import { Button, Checkbox } from "@heroui/react";
import { X } from "lucide-react";

interface ShoppingRowProps {
  name: string;
  /** Empty for none */
  amount: string;
  /** Second line, e.g. where a merged amount comes from */
  note?: string;
  isChecked: boolean;
  onToggle: (checked: boolean) => void;
  /** Shows a delete button when set; `deleteLabel` names it */
  onDelete?: () => void;
  deleteLabel?: string;
}

/** One row of the list; the whole row, including the box, toggles it. */
export const ShoppingRow: FC<ShoppingRowProps> = ({ name, amount, note, isChecked, onToggle, onDelete, deleteLabel }) => (
  <div className="shopping-row">
    <Checkbox className="checkbox--row" isSelected={isChecked} onChange={onToggle}>
      <Checkbox.Content>
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
        <span className="flex min-w-0 flex-1 flex-col">
          <span>{name}</span>
          {note && <span className="hint">{note}</span>}
        </span>
        {amount && <span className="hint font-bold">{amount}</span>}
      </Checkbox.Content>
    </Checkbox>
    {onDelete && (
      <Button isIconOnly variant="ghost" size="sm" className="me-2" aria-label={deleteLabel} onPress={onDelete}>
        <X />
      </Button>
    )}
  </div>
);
