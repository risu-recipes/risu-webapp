import { useEffect } from "react";

/** On opening the page and whenever `key` changes */
export function useScrollToEnd(key: unknown) {
  useEffect(() => {
    // In braces, since newer browsers return a promise here
    window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [key]);
}
