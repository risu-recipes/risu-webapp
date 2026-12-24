import type { FC, ReactNode } from "react";
import { Description, Label, ListBox } from "@heroui/react";
import { ChevronRight } from "lucide-react";

type SettingsRowProps = {
  /** Stable key of the row; the title may change while it is busy. */
  "id": string;
  "title": string;
  "description"?: string;
  "icon"?: ReactNode;
  /** Before the chevron, e.g. a count */
  "end"?: ReactNode;
  /** When the row says more than its title, e.g. "Notifications, 3 new" */
  "aria-label"?: string;
  "variant"?: "default" | "danger";
  /** A row that does its thing at once (print, mark as cooked) shows no chevron */
  "hideChevron"?: boolean;
  "isDisabled"?: boolean;
} & ({
  /** A row that opens a page is a link, so it shows its address and opens in a new tab like one */
  href: string;
  onPress?: never;
} | {
  /** A row that does something here (opens a sheet, logs out) */
  onPress: () => void;
  href?: never;
});

/**
 * A row of a list card that leads somewhere: icon, title with description, chevron. Put it in a `ListBox`.
 * Give it `href` to open a page; `AppShell` routes such links inside the app.
 */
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
