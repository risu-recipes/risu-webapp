import type { ComponentProps, FC, KeyboardEvent } from "react";
import { Input } from "@heroui/react";
import { use } from "react";
import { ComboBoxStateContext } from "react-aria-components";

interface ComboInputProps extends Pick<ComponentProps<typeof Input>, "onFocus" | "onKeyDownCapture"> {
  placeholder?: string;
  className?: string;
  /** Enter, unless the user arrowed into the open list to pick an option */
  onEnter?: (e: KeyboardEvent) => void;
}

/** The input of a combo box with free text; Enter moves on unless an option of the open list was reached with the arrow keys */
export const ComboInput: FC<ComboInputProps> = ({ placeholder, className, onEnter, ...rest }) => {
  const state = use(ComboBoxStateContext);
  // The state as last rendered: picking with Enter has already run when this handler is called
  const hasFocusedOption = Boolean(state?.isOpen && state.selectionManager.focusedKey != null);
  return (
    <Input
      {...rest}
      placeholder={placeholder}
      className={className}
      enterKeyHint={onEnter && "next"}
      onKeyDown={(e) => {
        if (e.key === "Enter" && hasFocusedOption) return;
        onEnter?.(e);
      }}
    />
  );
};
