import type { FC, PropsWithChildren } from "react";

interface SectionProps {
  label: string;
  /** The heading level: 2 right below the title of a page, 3 in a sheet, whose title is an `h2` */
  level?: 2 | 3;
  /** The label starts at the very edge, for a sheet whose sections hold text and no cards */
  isFlush?: boolean;
}

/** A part of a page or sheet: a small heading and what belongs to it, usually a card. */
export const Section: FC<PropsWithChildren<SectionProps>> = ({ label, level = 2, isFlush, children }) => {
  const Heading = `h${level}` as const;
  return (
    <section className="flex flex-col gap-2">
      <Heading className={isFlush ? "section-label" : "section-label px-1"}>{label}</Heading>
      {children}
    </section>
  );
};
