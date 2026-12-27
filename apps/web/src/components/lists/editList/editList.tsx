import type { FC, ReactNode } from "react";
import { Button, Card, Description, Label, ListBox } from "@heroui/react";
import { Pencil, Plus } from "lucide-react";

export interface EditListItem {
  id: string;
  name: string;
  description?: ReactNode;
  /** Decorative, hidden from screen readers */
  icon: ReactNode;
  editLabel: string;
}

interface EditListProps {
  label: string;
  items: EditListItem[];
  onSelect: (id: string) => void;
  /** Lists filled from elsewhere have none */
  newLabel?: string;
  onNew?: () => void;
}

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
