import { useHref } from "react-router";

/** The router would treat these as paths below the current page */
const outsideAddress = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

export function useAppHref(href: string): string {
  const isOutside = outsideAddress.test(href);
  const inside = useHref(isOutside ? "" : href);
  return isOutside ? href : inside;
}
