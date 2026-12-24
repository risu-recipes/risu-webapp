import type { ComponentProps, FC } from "react";
import { Button } from "@heroui/react";
import { ButtonContext } from "react-aria-components";

/**
 * A button inside a search field (like the filter button). The search field hands its clear button's
 * behaviour, focusing the input and emptying it, to every button inside; this one keeps its own, so
 * tapping it neither opens the keyboard nor clears the search.
 */
export const SearchFieldButton: FC<ComponentProps<typeof Button>> = (props) => (
  <ButtonContext value={null}>
    <Button {...props} />
  </ButtonContext>
);
