import type { ToastContentValue } from "@heroui/react";
import type { ComponentProps, FC } from "react";
import { Spinner, Toast } from "@heroui/react";
import { useSwipeAway } from "./useSwipeAway";

interface ToastMessageProps {
  toast: ComponentProps<typeof Toast<ToastContentValue>>["toast"];
}

/** One message with the parts HeroUI shows by default, which can also be swiped away */
export const ToastMessage: FC<ToastMessageProps> = ({ toast }) => {
  const { actionProps, description, indicator, isLoading, title, variant } = toast.content;
  const swipeProps = useSwipeAway(toast.key);
  return (
    <Toast toast={toast} variant={variant} {...swipeProps}>
      {indicator !== null && (
        <Toast.Indicator variant={variant}>
          {isLoading ? <Spinner color="current" size="sm" /> : indicator}
        </Toast.Indicator>
      )}
      <Toast.Content>
        {title && <Toast.Title>{title}</Toast.Title>}
        {description && <Toast.Description>{description}</Toast.Description>}
      </Toast.Content>
      {actionProps?.children && <Toast.ActionButton {...actionProps} />}
      <Toast.CloseButton />
    </Toast>
  );
};
