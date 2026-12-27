import type { FC, PropsWithChildren, ReactNode } from "react";
import { Link } from "react-router";

interface RecipeRowLinkProps {
  to: string;
  photo: ReactNode;
}

export const recipeRowPhoto = { className: "size-16 shrink-0 rounded-control", iconClassName: "size-6" };

/** Goes into a .list-row */
export const RecipeRowLink: FC<PropsWithChildren<RecipeRowLinkProps>> = ({ to, photo, children }) => (
  <Link to={to} className="flex min-w-0 flex-1 items-center gap-3 py-2">
    {photo}
    <div className="flex min-w-0 flex-1 flex-col">{children}</div>
  </Link>
);
