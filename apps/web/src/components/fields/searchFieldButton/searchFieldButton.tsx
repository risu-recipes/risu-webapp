import type { ComponentProps, FC } from "react";
import { Button } from "@heroui/react";
import { ButtonContext } from "react-aria-components";

/**
 * The search field gives its clear button's behaviour to every button inside. This one keeps its own, so a tap
 * neither opens the keyboard nor clears the search.
 */
export const SearchFieldButton: FC<ComponentProps<typeof Button>> = (props) => (
  <ButtonContext value={null}>
    <Button {...props} />
  </ButtonContext>
);
