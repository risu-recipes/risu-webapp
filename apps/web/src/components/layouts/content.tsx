import type { FC, PropsWithChildren } from "react";

interface ContentProps {
  className?: string;
  /** Keep a readable width on desktop (forms, lists, settings). */
  narrow?: boolean;
}

/** Padded, vertically stacked page body. */
export const Content: FC<PropsWithChildren<ContentProps>> = ({
  children,
  className = "",
  narrow = false,
}) => {
  return (
    <div
      className={`flex w-full flex-1 flex-col gap-3 px-5 pt-4 pb-6 md:pt-8 ${
        narrow ? "mx-auto md:max-w-2xl" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
};
