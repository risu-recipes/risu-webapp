import type { FC, PropsWithChildren } from "react";

/** Sticky bar at the bottom of a page holding its main action(s). */
export const ActionFooter: FC<PropsWithChildren> = ({ children }) => {
  return <footer className="action-footer">{children}</footer>;
};
