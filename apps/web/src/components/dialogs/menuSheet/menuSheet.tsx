import type { ComponentProps, FC, PropsWithChildren, ReactNode, RefObject } from "react";
import { Button, Card, ListBox, useOverlayState } from "@heroui/react";
import { Ellipsis } from "lucide-react";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { ResponsiveDialog } from "../responsiveDialog/responsiveDialog";

interface MenuItemBase {
  id: string;
  title: string;
  /** A short line under the title, e.g. what a setting holds now */
  description?: string;
  icon: ReactNode;
  isDisabled?: boolean;
  /** Red, in a card of its own at the end */
  isDanger?: boolean;
}

export type MenuSheetItem = MenuItemBase & (
  /** Opens a page */
  | { href: string; onPress?: never; opensMore?: never } |
  /** Does it at once, after the sheet closed; `opensMore` when that is another sheet (the row gets a chevron) */
  { onPress: () => void; opensMore?: boolean; href?: never }
);

interface MenuSheetProps {
  /** Names the button and the sheet for screen readers, e.g. "Options for Soup" */
  label: string;
  /** Shown as the sheet's heading: what the menu belongs to, for the ⋯ of a row. A page's own menu needs none. */
  title?: string;
  /** A line under the title */
  description?: string;
  items: MenuSheetItem[];
  /** Before the ⋯, given what opens the sheet: a title that opens it as well */
  beforeButton?: (open: () => void) => ReactNode;
  /** Another button than the ⋯ that opens the sheet, for an action that has to ask which one is meant */
  trigger?: (open: () => void) => ReactNode;
  size?: ComponentProps<typeof Button>["size"];
  /** The ⋯ button, to give it the focus back */
  buttonRef?: RefObject<HTMLButtonElement | null>;
}

/** The ⋯ button of a page or a row, and the sheet of rows it opens. Every ⋯ opens a sheet, never a dropdown. Children (a switch) come above the rows and leave it open. */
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
