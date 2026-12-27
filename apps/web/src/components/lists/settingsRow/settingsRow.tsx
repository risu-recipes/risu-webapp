import type { FC, ReactNode } from "react";
import { Description, Label, ListBox } from "@heroui/react";
import { ChevronRight } from "lucide-react";

type SettingsRowProps = {
  /** Stable key; the title may change while busy */
  "id": string;
  "title": string;
  "description"?: string;
  "icon"?: ReactNode;
  "end"?: ReactNode;
  "aria-label"?: string;
  "variant"?: "default" | "danger";
  /** For rows that act at once (print, mark as cooked) instead of opening a page */
  "hideChevron"?: boolean;
  "isDisabled"?: boolean;
} & ({
  /** A link, so it can open in a new tab */
  href: string;
  onPress?: never;
} | {
  onPress: () => void;
  href?: never;
});

/** Put it in a ListBox; AppShell routes href links inside the app */
export const SettingsRow: FC<SettingsRowProps> = ({
  id,
  title,
  description,
  icon,
  end,
  "aria-label": ariaLabel,
  variant,
  hideChevron,
  isDisabled,
  href,
  onPress,
}) => (
  <ListBox.Item
    id={id}
    textValue={title}
    aria-label={ariaLabel}
    variant={variant}
    isDisabled={isDisabled}
    href={href}
    onAction={onPress}
  >
    {icon}
    <div className="flex min-w-0 flex-1 flex-col">
      <Label className="row-title">{title}</Label>
      {description && <Description>{description}</Description>}
    </div>
    {end}
    {variant !== "danger" && !hideChevron && <ChevronRight className="list-chevron" aria-hidden />}
  </ListBox.Item>
);
