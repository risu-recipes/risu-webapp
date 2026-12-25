import type { FC } from "react";
import type { RecipeTileProps } from "../recipeTile/recipeTile";
import { Fragment } from "react";
import { SelectCheck } from "@/components/lists/selection/selectCheck";
import { RecipePhoto } from "../recipePhoto/recipePhoto";
import { RecipeRowLink, recipeRowPhoto } from "./recipeRowLink";

/** A recipe in a list, with the facts of its card (see `RecipeTile`): picture, title and one grey line that starts with the time. */
export const RecipeRow: FC<RecipeTileProps> = ({ recipe, categories, elsewhere, time, meta, action, check }) => {
  const facts = time ? [{ key: "time", node: <span>{time}</span> }, ...meta] : meta;
  const photo = <RecipePhoto recipe={recipe} categories={categories} src={elsewhere?.coverUrl} {...recipeRowPhoto} />;
  const factLine = (
    <span className="recipe-row__facts">
      {facts.map(({ key, node }, index) => (
        <Fragment key={key}>
          {index > 0 && <span aria-hidden="true">·</span>}
          {node}
        </Fragment>
      ))}
    </span>
  );
  return (
    <div className="list-row" data-select-id={recipe.id}>
      {check ? (
        <SelectCheck id={recipe.id} name={recipe.title} view="row" photo={photo} {...check}>
          <span className="row-title select-check__title line-clamp-2">{recipe.title}</span>
          {factLine}
        </SelectCheck>
      ) : (
        <RecipeRowLink to={elsewhere?.path ?? `/recipe/${recipe.id}`} photo={photo}>
          <h2 className="row-title line-clamp-2">{recipe.title}</h2>
          {factLine}
        </RecipeRowLink>
      )}
      {action}
    </div>
  );
};
