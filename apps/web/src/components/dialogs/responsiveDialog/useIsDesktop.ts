import { useMediaQuery } from "@/hooks/useMediaQuery";

/** Matches Tailwind's `md` breakpoint, where the desktop layout starts. */
export const useIsDesktop = (): boolean => useMediaQuery("(min-width: 768px)");
