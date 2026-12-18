import type { ComponentProps, FC } from "react";
import { NumberField } from "@heroui/react";
import { useEffect, useRef } from "react";
import { intlLocale } from "../../i18n/i18n";
import { decimalSeparator, withDecimalSeparator } from "../../utils/numberUtils";

/**
 * The input of a NumberField that takes "." and "," as the decimal separator
 * in any language. Without this, react-aria reads a German "1.5" as 15, as
 * "." groups thousands there. Use it with `NUMBER_FIELD_FORMAT`.
 */
export const DecimalInput: FC<ComponentProps<typeof NumberField.Input>> = (props) => {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    const decimal = decimalSeparator(intlLocale());
    // Runs before react-aria's own check, which would refuse or misread the text
    const swapSeparator = (event: InputEvent) => {
      const text = withDecimalSeparator(event.data, decimal);
      if (text === undefined) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      // Inserts like typing does, so react-aria checks it and undo still works

      document.execCommand("insertText", false, text);
    };
    input.addEventListener("beforeinput", swapSeparator, { capture: true });
    return () => input.removeEventListener("beforeinput", swapSeparator, { capture: true });
  }, []);

  return <NumberField.Input ref={ref} {...props} />;
};
