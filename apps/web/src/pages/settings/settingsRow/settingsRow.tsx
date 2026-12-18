import type { FC, ReactNode } from "react";
import { Description, Label, ListBox } from "@heroui/react";
import { ChevronRight } from "lucide-react";

interface SettingsRowProps {
  /** Stable key of the row; the title may change while it is busy. */
  id: string;
  title: string;
  description?: string;
  icon?: ReactNode;
  variant?: "default" | "danger";
  isDisabled?: boolean;
  onPress: () => void;
}

/** Item of a settings list: optional icon, title with description, chevron. */
export const SettingsRow: FC<SettingsRowProps> = ({
  id,
  title,
  description,
  icon,
  variant,
  isDisabled,
  onPress,
}) => (
  <ListBox.Item
    id={id}
    textValue={title}
    variant={variant}
    isDisabled={isDisabled}
    onAction={onPress}
  >
    {icon}
    <div className="flex flex-col">
      <Label>{title}</Label>
      {description && <Description>{description}</Description>}
    </div>
    {variant !== "danger" && <ChevronRight className="ms-auto" />}
  </ListBox.Item>
);
