import type { FC, PropsWithChildren } from "react";
import { PageFooter } from "../navigation/pageFooter/pageFooter";

interface ContentProps {
  className?: string;
  /** Keep a readable width on desktop (forms, lists, settings). */
  narrow?: boolean;
  /**
   * End the page with the app footer (logo, name, version). Only for the pages that scroll to their end: not sheets or flows.
   * The page above it is at least as tall as the screen, so the footer only shows on scrolling down, even under a short list.
   */
  pageFooter?: boolean;
}

/** Padded, vertically stacked page body. */
export const Content: FC<PropsWithChildren<ContentProps>> = ({
  children,
  className = "",
  narrow = false,
  pageFooter = false,
}) => {
  return (
    <div
      className={`flex w-full flex-1 flex-col gap-3 px-5 pt-4 pb-6 md:pt-8 ${
        narrow ? "mx-auto md:max-w-2xl" : ""
      } ${className}`}
    >
      {pageFooter ? (
        <>
          {/* An empty state keeps its own height here: grown to the screen-tall body it would push what follows it out of sight */}
          <div className={`flex min-h-screen flex-col gap-3 [&_.page-state]:flex-none ${className}`} data-testid="page-body">
            {children}
          </div>
          <PageFooter />
        </>
      ) : (
        children
      )}
    </div>
  );
};
