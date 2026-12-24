import { text } from "../../json";

/** The name of a website by its address ("example.com"), "" for what is no address */
export function siteOf(url: string): string {
  return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : "";
}

/** The sources of a recipe of which only the address is known; none for what is no address */
export function sourcesOfLink(link: unknown): { name: string; url: string }[] {
  const url = text(link);
  return URL.canParse(url) ? [{ name: siteOf(url), url }] : [];
}
