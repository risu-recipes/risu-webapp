import type { FC } from "react";
import type { RecipeTileProps } from "../recipeTile/recipeTile";
import { Fragment } from "react";
import { RecipePhoto } from "../recipePhoto/recipePhoto";
import { RecipeRowLink, recipeRowPhoto } from "./recipeRowLink";

/** A recipe in a list, with the facts of its card (see `RecipeTile`): picture, title and one grey line that starts with the time. */
export const RecipeRow: FC<RecipeTileProps> = ({ recipe, categories, time, meta, action }) => {
  const facts = time ? [{ key: "time", node: <span>{time}</span> }, ...meta] : meta;
  return (
    <div className="list-row">
      <RecipeRowLink to={`/recipe/${recipe.id}`} photo={<RecipePhoto recipe={recipe} categories={categories} {...recipeRowPhoto} />}>
        <h2 className="row-title line-clamp-2">{recipe.title}</h2>
        <span className="recipe-row__facts">
          {facts.map(({ key, node }, index) => (
            <Fragment key={key}>
              {index > 0 && <span aria-hidden="true">·</span>}
              {node}
            </Fragment>
          ))}
        </span>
      </RecipeRowLink>
      {action}
    </div>
  );
};
