import type { FC, PropsWithChildren, ReactNode } from "react";
import { Link } from "react-router";

interface RecipeRowLinkProps {
  to: string;
  /** Sized with `recipeRowPhoto` */
  photo: ReactNode;
}

/** Shape of the picture at the start of a row, and the size of the icon that stands in for one */
export const recipeRowPhoto = { className: "size-16 shrink-0 rounded-control", iconClassName: "size-6" };

/** What a list row of a recipe opens: the picture, and the title with the lines under it. It goes into a `.list-row`. */
export const RecipeRowLink: FC<PropsWithChildren<RecipeRowLinkProps>> = ({ to, photo, children }) => (
  <Link to={to} className="flex min-w-0 flex-1 items-center gap-3 py-2">
    {photo}
    <div className="flex min-w-0 flex-1 flex-col">{children}</div>
  </Link>
);
