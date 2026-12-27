import type { ComponentProps, FC, PropsWithChildren, ReactNode, RefObject } from "react";
import { Button, Card, ListBox, useOverlayState } from "@heroui/react";
import { Ellipsis } from "lucide-react";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { ResponsiveDialog } from "../responsiveDialog/responsiveDialog";

interface MenuItemBase {
  id: string;
  title: string;
  description?: string;
  icon: ReactNode;
  isDisabled?: boolean;
  isDanger?: boolean;
}

export type MenuSheetItem = MenuItemBase & (
  | { href: string; onPress?: never; opensMore?: never } |
  /** opensMore shows a chevron: it opens another sheet */
  { onPress: () => void; opensMore?: boolean; href?: never }
);

interface MenuSheetProps {
  label: string;
  /** The sheet's heading, for the menu of a row; a page's own menu needs none */
  title?: string;
  description?: string;
  items: MenuSheetItem[];
  beforeButton?: (open: () => void) => ReactNode;
  trigger?: (open: () => void) => ReactNode;
  size?: ComponentProps<typeof Button>["size"];
  buttonRef?: RefObject<HTMLButtonElement | null>;
}

/** Every ⋯ opens a sheet, never a dropdown */
export const MenuSheet: FC<PropsWithChildren<MenuSheetProps>> = ({ label, title, description: titleDescription, items, beforeButton, trigger, size, buttonRef, children }) => {
  const sheet = useOverlayState();
  const groups = [items.filter((item) => !item.isDanger), items.filter((item) => item.isDanger)].filter((group) => group.length > 0);
  return (
    <>
      {beforeButton?.(sheet.open)}
      {trigger ? trigger(sheet.open) : (
        <Button ref={buttonRef} isIconOnly variant="ghost" size={size} aria-label={label} onPress={sheet.open}>
          <Ellipsis />
        </Button>
      )}
      <ResponsiveDialog isOpen={sheet.isOpen} onOpenChange={sheet.setOpen} title={title ?? label} description={titleDescription} isTitleHidden={!title}>
        <ResponsiveDialog.Body className={title ? "flex flex-col gap-4" : "flex flex-col gap-4 pt-2"}>
          {children}
          {groups.map((group) => (
            <Card key={group[0]!.id} className="list-card">
              <ListBox aria-label={group[0]!.isDanger ? group[0]!.title : label}>
                {group.map(({ id, title: rowTitle, description, icon, isDisabled, isDanger, href, onPress, opensMore }) => {
                  const row = { id, icon, isDisabled, title: rowTitle, description, variant: isDanger ? "danger" as const : undefined };
                  return href !== undefined
                    ? <SettingsRow key={id} {...row} href={href} />
                    : (
                        <SettingsRow
                          key={id}
                          {...row}
                          hideChevron={!opensMore}
                          onPress={() => {
                            sheet.close();
                            onPress();
                          }}
                        />
                      );
                })}
              </ListBox>
            </Card>
          ))}
        </ResponsiveDialog.Body>
      </ResponsiveDialog>
    </>
  );
};
