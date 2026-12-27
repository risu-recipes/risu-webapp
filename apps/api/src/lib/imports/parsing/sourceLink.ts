import { text } from "../../json";

/** The website's name, such as "example.com"; "" when `url` is not an address */
export function siteOf(url: string): string {
  return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : "";
}

export function sourcesOfLink(link: unknown): { name: string; url: string }[] {
  const url = text(link);
  return URL.canParse(url) ? [{ name: siteOf(url), url }] : [];
}
