import type { FC, PropsWithChildren } from "react";
import { PageFooter } from "../navigation/pageFooter/pageFooter";

interface ContentProps {
  className?: string;
  narrow?: boolean;
  /**
   * Only for pages that scroll to their end. The page body is at least screen-tall, so the footer only shows on
   * scrolling down.
   */
  pageFooter?: boolean;
}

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
          {/* Grown to the screen-tall body, an empty state would push what follows out of sight */}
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
