import type { FC, PropsWithChildren } from "react";

interface SectionProps {
  label: string;
  /** Heading level: 2 on a page, 3 in a sheet, whose title is an `h2` */
  level?: 2 | 3;
  /** For sheet sections with text and no cards */
  isFlush?: boolean;
}

export const Section: FC<PropsWithChildren<SectionProps>> = ({ label, level = 2, isFlush, children }) => {
  const Heading = `h${level}` as const;
  return (
    <section className="flex flex-col gap-2">
      <Heading className={isFlush ? "section-label" : "section-label px-1"}>{label}</Heading>
      {children}
    </section>
  );
};
