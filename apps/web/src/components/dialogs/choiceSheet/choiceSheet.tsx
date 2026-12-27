import type { Key } from "react";
import { Card, Description, Label, ListBox } from "@heroui/react";
import { ResponsiveDialog } from "../responsiveDialog/responsiveDialog";

export interface Choice<Id extends string> {
  id: Id;
  label: string;
  description?: string;
  /** Language of the label (each language is named in itself) */
  lang?: string;
}

interface ChoiceSheetProps<Id extends string> {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Also the name of the list */
  title: string;
  description?: string;
  options: Choice<Id>[];
  value: Id | null;
  /** The sheet closes right after */
  onChange: (id: Id) => void;
}

export function ChoiceSheet<Id extends string>({ isOpen, onOpenChange, title, description, options, value, onChange }: ChoiceSheetProps<Id>) {
  const choose = (keys: "all" | Set<Key>) => {
    const [next] = keys === "all" ? [] : keys;
    if (next !== undefined && next !== value) onChange(String(next) as Id);
    onOpenChange(false);
  };
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={title} description={description} size="sm">
      <ResponsiveDialog.Body>
        <Card className="list-card">
          <ListBox aria-label={title} selectionMode="single" selectedKeys={new Set(value === null ? [] : [value])} onSelectionChange={choose}>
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
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
}
