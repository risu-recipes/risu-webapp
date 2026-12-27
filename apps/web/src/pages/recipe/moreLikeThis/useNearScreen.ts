import { useEffect, useState } from "react";

const nearMargin = "400px 0px";

/** Stays true; true at once where the browser cannot tell */
export function useNearScreen() {
  const [element, setElement] = useState<Element | null>(null);
  const [isNear, setIsNear] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (!element || isNear) return;
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setIsNear(true), { rootMargin: nearMargin });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, isNear]);
  return { ref: setElement, isNear };
}
