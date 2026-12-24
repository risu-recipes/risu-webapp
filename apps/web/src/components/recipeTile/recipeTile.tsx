import type { RecipeMeta } from "@risu/shared/recipe";
import type { FC, ReactNode } from "react";
import type { RecipeCategory } from "../../models/recipe";
import { Chip } from "@heroui/react";
import { Fragment } from "react";
import { Link } from "react-router";
import { RecipePhoto } from "../recipePhoto/recipePhoto";

export interface RecipeTileProps {
  recipe: Pick<RecipeMeta, "id" | "hasCover" | "imageVersion"> & { title: string };
  categories: RecipeCategory[];
  /** The time chip on the photo; none when it is unset */
  time?: string;
  /** The grey line under the title: its parts, set apart by dots. It is beside the link, so a part can be a link. */
  meta: { key: string; node: ReactNode }[];
  /** A button over the photo's corner (save) */
  action?: ReactNode;
}

/** A recipe in a grid: photo with the time, the title, a grey line and an optional action. */
export const RecipeTile: FC<RecipeTileProps> = ({ recipe, categories, time, meta, action }) => (
  <div className="relative min-w-0">
    <Link to={`/recipe/${recipe.id}`} className="block">
      <div className="relative overflow-hidden rounded-card">
        <RecipePhoto recipe={recipe} categories={categories} className="aspect-4/3 w-full" />
        {time && <Chip className="absolute bottom-2 left-2">{time}</Chip>}
      </div>
      <h2 className="row-title mt-2 truncate">{recipe.title}</h2>
    </Link>
    <p className="text-muted flex items-center gap-1 text-xs">
      {meta.map(({ key, node }, index) => (
        <Fragment key={key}>
          {index > 0 && <span aria-hidden="true">·</span>}
          {node}
        </Fragment>
      ))}
    </p>
    {action}
  </div>
);
