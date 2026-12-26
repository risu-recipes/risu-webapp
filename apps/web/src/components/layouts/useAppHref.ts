import { useHref } from "react-router";

/** "https://…", "mailto:…" or "//…", which the router would take for a path below the current page */
const outsideAddress = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

/** The address behind a HeroUI link: paths of the app as the router has them, addresses outside the app as they are */
export function useAppHref(href: string): string {
  const isOutside = outsideAddress.test(href);
  const inside = useHref(isOutside ? "" : href);
  return isOutside ? href : inside;
}
