import type { RecipeMeta } from "@risu/shared/recipe";
import type { FC, ReactNode } from "react";
import type { SelectCheckState } from "@/components/lists/selection/selectCheck";
import type { RecipeCategory } from "@/models/recipe";
import { Chip } from "@heroui/react";
import { Fragment } from "react";
import { Link } from "react-router";
import { SelectCheck } from "@/components/lists/selection/selectCheck";
import { RecipePhoto } from "../recipePhoto/recipePhoto";

export interface RecipeTileProps {
  recipe: Pick<RecipeMeta, "id" | "hasCover" | "coverPosition" | "imageVersion"> & { title: string };
  categories: RecipeCategory[];
  /** Where it opens, and its small picture (null for none), for a recipe of another server; one of this server is found by its id */
  elsewhere?: { path: string; coverUrl: string | null };
  /** The time chip on the photo; none when it is unset */
  time?: string;
  /** The grey line under the title: its parts, set apart by dots. It is beside the link, so a part can be a link. */
  meta: { key: string; node: ReactNode }[];
  /** A button over the photo's corner (save) */
  action?: ReactNode;
  /** While recipes are selected: a tap selects the recipe instead of opening it */
  check?: SelectCheckState;
}

/** A recipe in a grid: photo with the time, the title, a grey line and an optional action. */
export const RecipeTile: FC<RecipeTileProps> = ({ recipe, categories, elsewhere, time, meta, action, check }) => {
  const photo = (
    <span className="relative block overflow-hidden rounded-card">
      <RecipePhoto recipe={recipe} categories={categories} src={elsewhere?.coverUrl} className="aspect-4/3 w-full" />
      {time && <Chip className="absolute bottom-2 left-2">{time}</Chip>}
    </span>
  );
  const metaLine = (
    <span className="text-muted flex items-center gap-1 text-xs">
      {meta.map(({ key, node }, index) => (
        <Fragment key={key}>
          {index > 0 && <span aria-hidden="true">·</span>}
          {node}
        </Fragment>
      ))}
    </span>
  );
  return (
    <div className="relative min-w-0" data-select-id={recipe.id}>
      {check ? (
        <SelectCheck id={recipe.id} name={recipe.title} view="card" photo={photo} {...check}>
          <span className="row-title select-check__title truncate">{recipe.title}</span>
          {metaLine}
        </SelectCheck>
      ) : (
        <>
          <Link to={elsewhere?.path ?? `/recipe/${recipe.id}`} className="block">
            {photo}
            <h2 className="row-title mt-2 truncate">{recipe.title}</h2>
          </Link>
          {metaLine}
        </>
      )}
      {action}
    </div>
  );
};
