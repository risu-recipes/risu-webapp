import type { FC, PropsWithChildren } from "react";

export const EditorSection: FC<PropsWithChildren<{ title: string }>> = ({ title, children }) => (
  <section className="flex flex-col gap-2 pt-2">
    <h2 className="section-label px-1">{title}</h2>
    {children}
  </section>
);
