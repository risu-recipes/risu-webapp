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
  /** Path and small picture of a recipe on another server; one of this server is found by its id */
  elsewhere?: { path: string; coverUrl: string | null };
  time?: string;
  /** Beside the link, so a part can be a link */
  meta: { key: string; node: ReactNode }[];
  action?: ReactNode;
  check?: SelectCheckState;
}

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
