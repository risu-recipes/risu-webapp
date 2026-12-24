import type { FC, PropsWithChildren, ReactNode } from "react";
import { Checkbox } from "@heroui/react";

/** How a row or a card of a recipe is drawn while recipes are selected: a tap selects it instead of opening it */
export interface RecipeCheckState {
  isSelected: boolean;
  onToggle: (recipeId: string) => void;
}

interface RecipeCheckProps extends RecipeCheckState {
  recipe: { id: string; title: string };
  view: "row" | "card";
  /** Gets the mark at its corner, and the ring while it is selected */
  photo: ReactNode;
}

/** The whole recipe as one checkbox, named after its title: the picture with the mark, and the texts. */
export const RecipeCheck: FC<PropsWithChildren<RecipeCheckProps>> = ({ recipe, view, photo, isSelected, onToggle, children }) => (
  <Checkbox className={`recipe-check recipe-check--${view}`} aria-label={recipe.title} isSelected={isSelected} onChange={() => onToggle(recipe.id)}>
    <Checkbox.Content>
      <span className="recipe-check__photo">
        {photo}
        <Checkbox.Control>
          <Checkbox.Indicator />
        </Checkbox.Control>
      </span>
      <span className="recipe-check__text">{children}</span>
    </Checkbox.Content>
  </Checkbox>
);
