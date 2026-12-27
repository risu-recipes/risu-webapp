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

/** Enter moves on unless an option was reached with the arrow keys */
export const ComboInput: FC<ComboInputProps> = ({ placeholder, className, onEnter, ...rest }) => {
  const state = use(ComboBoxStateContext);
  // Last rendered state: an Enter pick has already run by now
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
