import type { LucideIcon } from "lucide-react";
import type { FC, PropsWithChildren, ReactNode } from "react";

interface PageStateProps {
  icon: LucideIcon;
  title: string;
  /** Buttons or links below the text. */
  actions?: ReactNode;
}

/**
 * Centered full-page message with an icon; the base of not-found, error and empty states.
 * It fills the free height of a page, but not on pages with the app footer (see `Content`).
 */
export const PageState: FC<PropsWithChildren<PageStateProps>> = ({
  icon: Icon,
  title,
  actions,
  children,
}) => (
  <div className="page-state flex flex-1 flex-col items-center justify-center gap-2 px-5 py-16 text-center">
    <Icon className="text-muted size-10" strokeWidth={1.5} aria-hidden />
    <h1 className="section-title">{title}</h1>
    <p className="hint max-w-xs">{children}</p>
    {actions && <div className="mt-3 flex flex-wrap justify-center gap-2">{actions}</div>}
  </div>
);
