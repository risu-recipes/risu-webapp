import type { FC, PropsWithChildren } from "react";

export const ActionFooter: FC<PropsWithChildren> = ({ children }) => {
  return <footer className="action-footer">{children}</footer>;
};
