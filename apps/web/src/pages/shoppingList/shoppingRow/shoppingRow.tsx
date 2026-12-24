import type { FC, ReactNode } from "react";
import { Checkbox } from "@heroui/react";

interface ShoppingRowProps {
  name: string;
  /** Empty for none */
  amount: string;
  /** Second line, e.g. where a merged amount comes from */
  note?: string;
  isChecked: boolean;
  onToggle: (checked: boolean) => void;
  /** At the end of the row, beside what ticks it (the ⋯ of an item typed in by hand) */
  end?: ReactNode;
}

/** One row of the list: tapping it anywhere, but for its `end`, ticks it. */
export const ShoppingRow: FC<ShoppingRowProps> = ({ name, amount, note, isChecked, onToggle, end }) => (
  <div className="shopping-row">
    <Checkbox className="checkbox--row" aria-label={[name, amount, note].filter(Boolean).join(" ")} isSelected={isChecked} onChange={onToggle}>
      <Checkbox.Content>
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
        <span className="flex min-w-0 flex-1 flex-col wrap-anywhere">
          <span>{name}</span>
          {note && <span className="hint">{note}</span>}
        </span>
        {amount && <span className="hint max-w-1/2 shrink-0 text-end font-bold wrap-anywhere">{amount}</span>}
      </Checkbox.Content>
    </Checkbox>
    {end}
  </div>
);
