import type { FC, ReactNode } from "react";
import { Button, Card, Description, Label, ListBox } from "@heroui/react";
import { Pencil, Plus } from "lucide-react";

export interface EditListItem {
  id: string;
  name: string;
  /** Second line under the name, e.g. how many recipes use it */
  description?: ReactNode;
  /** Shown before the name; decorative, so it is hidden from screen readers */
  icon: ReactNode;
  /** Accessible name of the pencil, e.g. "Edit Soups" */
  editLabel: string;
}

interface EditListProps {
  /** Accessible name of the list */
  label: string;
  items: EditListItem[];
  onSelect: (id: string) => void;
  /** Text of the button below the list that adds an entry; lists whose entries come from elsewhere have none */
  newLabel?: string;
  onNew?: () => void;
}

/** Card with a row per entry (icon, name, optional description and a pencil) that opens it, and a button for a new one. */
export const EditList: FC<EditListProps> = ({ label, items, onSelect, newLabel, onNew }) => (
  <Card className="list-card">
    <ListBox aria-label={label}>
      {items.map((item) => (
        <ListBox.Item key={item.id} id={item.id} textValue={item.name} onAction={() => onSelect(item.id)}>
          {item.icon}
          <div className="flex flex-col">
            <Label>
              <bdi>{item.name}</bdi>
            </Label>
            {item.description && <Description>{item.description}</Description>}
          </div>
          <Pencil className="ms-auto" aria-label={item.editLabel} role="img" />
        </ListBox.Item>
      ))}
    </ListBox>
    {newLabel && onNew && (
      <div className="p-2">
        <Button fullWidth variant="secondary" onPress={onNew}>
          <Plus />
          {newLabel}
        </Button>
      </div>
    )}
  </Card>
);
