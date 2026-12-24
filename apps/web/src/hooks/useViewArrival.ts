import { useEffect, useRef } from "react";
import { arriveAt } from "@/components/layouts/usePageArrival";

/** What `usePageArrival` does for a new page, for a view that replaces another one on the same page: `title` is its heading. */
export function useViewArrival(title: string): void {
  const shownRef = useRef(title);

  useEffect(() => {
    if (shownRef.current === title) return;
    shownRef.current = title;
    const heading = document.querySelector<HTMLElement>("main h1") ?? document.querySelector<HTMLElement>("h1");
    if (heading) arriveAt(heading, heading.closest("main") ?? document.body, true);
  }, [title]);
}
