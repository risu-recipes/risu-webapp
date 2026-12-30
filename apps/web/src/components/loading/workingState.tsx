import type { FC, PropsWithChildren, ReactNode } from "react";
import { Spinner } from "@heroui/react";
import { useEffect, useRef } from "react";

interface WorkingStateProps {
  title: string;
  actions?: ReactNode;
}

/** Starts at its heading for screen readers, as the focused element is gone */
export const WorkingState: FC<PropsWithChildren<WorkingStateProps>> = ({ title, actions, children }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-5 py-16 text-center">
      <Spinner size="lg" aria-hidden />
      <h1 ref={headingRef} tabIndex={-1} className="section-title mt-3 outline-none">
        {title}
      </h1>
      {children && (
        <p role="status" className="text-muted max-w-sm">
          {children}
        </p>
      )}
      {actions && <div className="mt-3 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  );
};
