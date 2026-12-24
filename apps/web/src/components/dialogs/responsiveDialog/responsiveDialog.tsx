import type { FC, PropsWithChildren, ReactNode } from "react";
import { Button, Drawer, Modal } from "@heroui/react";
import { createContext, use, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { commitFocusedField, resetDrag } from "./dismiss";
import { closeAfterEnter } from "./enterAnimations";
import { useIsDesktop } from "./useIsDesktop";

const IsDesktopContext = createContext(false);

interface ResponsiveDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: ReactNode;
  /** A line under the title, e.g. what the sheet is about */
  description?: string;
  /** The title only names the dialog for screen readers; nothing is drawn above the body (a sheet of actions) */
  isTitleHidden?: boolean;
  /** Content next to the title, e.g. a reset button. */
  headerEnd?: ReactNode;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
}

/**
 * Dialog that slides up from the bottom on mobile and is a centered modal on
 * desktop. Put content in `ResponsiveDialog.Body` and actions in
 * `ResponsiveDialog.Footer` (with `ResponsiveDialog.Cancel` as its dismiss button); they must stay direct
 * children of the dialog.
 * For a form, put it inside the body and point the footer's submit button at
 * it: `<Button type="submit" form="form-id">`.
 */
const ResponsiveDialogRoot: FC<ResponsiveDialogProps> = ({
  isOpen,
  onOpenChange,
  title,
  description,
  isTitleHidden,
  headerEnd,
  size = "md",
  children,
}) => {
  const isDesktop = useIsDesktop();
  const headerClass = headerEnd ? "flex-row items-center justify-between" : "";
  const backdropRef = useRef<HTMLDivElement>(null);
  const isOpenRef = useRef(isOpen);
  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  /** A swipe down, Escape or a tap behind the dialog; its own buttons close it without coming here */
  const dismiss = () => {
    const backdrop = backdropRef.current;
    commitFocusedField(backdrop);
    onOpenChange(false);
    // It may stay open (to ask first): then it goes back up from where the finger left it
    requestAnimationFrame(() => isOpenRef.current && resetDrag(backdrop));
  };
  // While it still opens (a double tap on its button) this waits until it is open
  const handleOpenChange = (open: boolean) => (open ? onOpenChange(true) : closeAfterEnter(backdropRef.current, dismiss));

  const content = isDesktop ? (
    <Modal.Backdrop ref={backdropRef} isOpen={isOpen} onOpenChange={handleOpenChange}>
      <Modal.Container size={size}>
        <Modal.Dialog>
          {isTitleHidden ? (
            <Modal.Heading className="sr-only">{title}</Modal.Heading>
          ) : (
            <Modal.Header className={headerClass}>
              <div className="flex min-w-0 flex-col gap-1">
                <Modal.Heading>{title}</Modal.Heading>
                {description && <p className="hint">{description}</p>}
              </div>
              {headerEnd}
            </Modal.Header>
          )}
          {children}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  ) : (
    <Drawer.Backdrop ref={backdropRef} isOpen={isOpen} onOpenChange={handleOpenChange}>
      <Drawer.Content placement="bottom">
        <Drawer.Dialog>
          <Drawer.Handle />
          {isTitleHidden ? (
            <Drawer.Heading className="sr-only">{title}</Drawer.Heading>
          ) : (
            <Drawer.Header className={headerClass}>
              <div className="flex min-w-0 flex-col gap-1">
                <Drawer.Heading>{title}</Drawer.Heading>
                {description && <p className="hint">{description}</p>}
              </div>
              {headerEnd}
            </Drawer.Header>
          )}
          {children}
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  );

  return (
    <IsDesktopContext value={isDesktop}>
      {isDesktop ? <Modal>{content}</Modal> : <Drawer>{content}</Drawer>}
    </IsDesktopContext>
  );
};

interface SlotProps {
  className?: string;
}

const Body: FC<PropsWithChildren<SlotProps>> = ({ className, children }) =>
  use(IsDesktopContext) ? (
    <Modal.Body className={className}>{children}</Modal.Body>
  ) : (
    <Drawer.Body className={className}>{children}</Drawer.Body>
  );

const Footer: FC<PropsWithChildren<SlotProps>> = ({ className, children }) =>
  use(IsDesktopContext) ? (
    <Modal.Footer className={className}>{children}</Modal.Footer>
  ) : (
    <Drawer.Footer className={className}>{children}</Drawer.Footer>
  );

/** The dismiss button of a footer, the same in every dialog and sheet. */
const Cancel: FC<{ onPress: () => void }> = ({ onPress }) => {
  const { t } = useTranslation();
  return (
    <Button variant="tertiary" onPress={onPress}>
      {t("actions.cancel")}
    </Button>
  );
};

export const ResponsiveDialog = Object.assign(ResponsiveDialogRoot, {
  Body,
  Footer,
  Cancel,
});
