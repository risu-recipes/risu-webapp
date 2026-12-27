import type { FC, PropsWithChildren, ReactNode } from "react";
import { Checkbox } from "@heroui/react";

export interface SelectCheckState {
  isSelected: boolean;
  onToggle: (id: string) => void;
}

interface SelectCheckProps extends SelectCheckState {
  id: string;
  /** Names the checkbox */
  name: string;
  view: "row" | "card";
  photo: ReactNode;
}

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
