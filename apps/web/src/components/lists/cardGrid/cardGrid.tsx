import type { FC, PropsWithChildren } from "react";

/** The grid of recipe and collection cards. */
export const CardGrid: FC<PropsWithChildren> = ({ children }) => (
  <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 sm:grid-cols-3 md:grid-cols-4">{children}</div>
);
