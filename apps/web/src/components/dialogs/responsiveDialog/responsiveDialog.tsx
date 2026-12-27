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
  description?: string;
  isTitleHidden?: boolean;
  headerEnd?: ReactNode;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
}

/**
 * Body and Footer must stay direct children. For a form, put it in Body and point the Footer button at it:
 * `<Button type="submit" form="form-id">`.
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

  /** The dialog's own buttons do not go through here */
  const dismiss = () => {
    const backdrop = backdropRef.current;
    commitFocusedField(backdrop);
    onOpenChange(false);
    // If it stays open (to ask first), slide it back up
    requestAnimationFrame(() => isOpenRef.current && resetDrag(backdrop));
  };
  // If it is still opening (double tap), the close waits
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
