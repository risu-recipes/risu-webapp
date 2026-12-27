import { useMediaQuery } from "@/hooks/useMediaQuery";

/** Matches Tailwind's md breakpoint */
export const useIsDesktop = (): boolean => useMediaQuery("(min-width: 768px)");
