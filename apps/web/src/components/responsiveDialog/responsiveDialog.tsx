import type { FC, PropsWithChildren, ReactNode } from "react";
import { Button, Drawer, Modal } from "@heroui/react";
import { createContext, useContext } from "react";
import { useTranslation } from "react-i18next";
import { useIsDesktop } from "../../hooks/useIsDesktop";

const IsDesktopContext = createContext(false);

interface ResponsiveDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: ReactNode;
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
  headerEnd,
  size = "md",
  children,
}) => {
  const isDesktop = useIsDesktop();
  const headerClass = headerEnd ? "flex-row items-center justify-between" : "";

  const content = isDesktop ? (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Container size={size}>
        <Modal.Dialog>
          <Modal.Header className={headerClass}>
            <Modal.Heading>{title}</Modal.Heading>
            {headerEnd}
          </Modal.Header>
          {children}
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  ) : (
    <Drawer.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Drawer.Content placement="bottom">
        <Drawer.Dialog>
          <Drawer.Handle />
          <Drawer.Header className={headerClass}>
            <Drawer.Heading>{title}</Drawer.Heading>
            {headerEnd}
          </Drawer.Header>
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
  useContext(IsDesktopContext) ? (
    <Modal.Body className={className}>{children}</Modal.Body>
  ) : (
    <Drawer.Body className={className}>{children}</Drawer.Body>
  );

const Footer: FC<PropsWithChildren<SlotProps>> = ({ className, children }) =>
  useContext(IsDesktopContext) ? (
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
