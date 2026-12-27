import type { FC } from "react";
import { Input } from "@heroui/react";
import { use } from "react";
import { ComboBoxStateContext } from "react-aria-components";

/** Text is selected on focus; Enter takes the first match */
export const TimeZoneInput: FC = () => {
  const state = use(ComboBoxStateContext);
  // The state as last rendered: when Enter reaches this handler, the combo box has already picked the highlighted zone or put the old one back
  const hasFocusedOption = Boolean(state?.isOpen && state.selectionManager.focusedKey != null);
  const hasTyped = Boolean(state?.inputValue.trim() && state.inputValue !== state.selectedItem?.textValue);
  return (
    <Input
      onFocus={({ currentTarget }) => {
        // React Aria also sends a focus event when an option loses its highlight, in the middle of typing
        if (currentTarget.value === state?.selectedItem?.textValue) currentTarget.select();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || !state?.isOpen || hasFocusedOption || !hasTyped) return;
        const first = state.collection.getFirstKey();
        if (first !== null) state.setSelectedKey(first);
      }}
    />
  );
};
