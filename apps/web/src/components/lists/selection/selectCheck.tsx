import type { FC, PropsWithChildren, ReactNode } from "react";
import { Checkbox } from "@heroui/react";

/** How a row or a card is drawn while items of its list are selected: a tap selects it instead of opening it */
export interface SelectCheckState {
  isSelected: boolean;
  onToggle: (id: string) => void;
}

interface SelectCheckProps extends SelectCheckState {
  id: string;
  /** What the item is called, which names the checkbox */
  name: string;
  view: "row" | "card";
  /** Gets the mark at its corner, and the ring while it is selected */
  photo: ReactNode;
}

/** A whole recipe or collection as one checkbox: the picture with the mark, and the texts. */
export const SelectCheck: FC<PropsWithChildren<SelectCheckProps>> = ({ id, name, view, photo, isSelected, onToggle, children }) => (
  <Checkbox className={`select-check select-check--${view}`} aria-label={name} isSelected={isSelected} onChange={() => onToggle(id)}>
    <Checkbox.Content>
      <span className="select-check__photo">
        {photo}
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
      </span>
      <span className="select-check__text">{children}</span>
    </Checkbox.Content>
  </Checkbox>
);
