import type { Key } from "react";
import { Card, Description, Label, ListBox } from "@heroui/react";

export interface Choice<Id extends string> {
  id: Id;
  label: string;
  description?: string;
  /** Language of the label (each language is named in itself) */
  lang?: string;
}

interface ChoiceListProps<Id extends string> {
  /** For screen readers */
  label: string;
  options: Choice<Id>[];
  value: Id | null;
  /** Also called when the chosen one is tapped again */
  onChoose: (id: Id) => void;
}

/** One of a few options, each a row with a tick */
export function ChoiceList<Id extends string>({ label, options, value, onChoose }: ChoiceListProps<Id>) {
  // Tapping the chosen row empties the selection, so the row stays chosen
  const choose = (keys: "all" | Set<Key>) => {
    const [next = value] = keys === "all" ? [] : keys;
    if (next !== null) onChoose(String(next) as Id);
  };
  return (
    <Card className="list-card">
      <ListBox aria-label={label} selectionMode="single" selectedKeys={new Set(value === null ? [] : [value])} onSelectionChange={choose}>
        {options.map((option) => (
          <ListBox.Item key={option.id} id={option.id} textValue={option.label} lang={option.lang}>
            <div className="flex min-w-0 flex-1 flex-col">
              <Label className="row-title">{option.label}</Label>
              {option.description && <Description>{option.description}</Description>}
            </div>
            <ListBox.ItemIndicator />
          </ListBox.Item>
        ))}
      </ListBox>
    </Card>
  );
}
