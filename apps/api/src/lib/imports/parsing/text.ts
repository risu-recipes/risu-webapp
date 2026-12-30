import { withoutElements, withoutTags } from "./html";

const namedEntities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: "\"",
  apos: "'",
  nbsp: " ",
  ndash: "\u2013",
  mdash: "\u2014",
  hellip: "\u2026",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201C",
  rdquo: "\u201D",
  bull: "\u2022",
  deg: "\u00B0",
  frac12: "\u00BD",
  frac13: "\u2153",
  frac14: "\u00BC",
  frac34: "\u00BE",
  times: "\u00D7",
  eacute: "\u00E9",
  egrave: "\u00E8",
  agrave: "\u00E0",
  aacute: "\u00E1",
  ccedil: "\u00E7",
  ntilde: "\u00F1",
  auml: "\u00E4",
  ouml: "\u00F6",
  uuml: "\u00FC",
  Auml: "\u00C4",
  Ouml: "\u00D6",
  Uuml: "\u00DC",
  szlig: "\u00DF",
  euro: "\u20AC",
  copy: "\u00A9",
};

function fromCodePoint(code: number, fallback: string): string {
  return code > 0 && code <= 0x10FFFF && !(code >= 0xD800 && code <= 0xDFFF) ? String.fromCodePoint(code) : fallback;
}

/** Unknown entities stay */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, body: string) => {
    if (body[0] === "#") {
      const hex = body[1] === "x" || body[1] === "X";
      return fromCodePoint(Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10), whole);
    }
    return namedEntities[body] ?? whole;
  });
}

/** Far beyond any recipe field; the rest is dropped unread */
const maxMarkupLength = 200_000;

/** Block tags become line breaks; tags removed, entities decoded, spaces collapsed */
export function plainText(value: string): string {
  const withBreaks = value.slice(0, maxMarkupLength).replace(/<\s*br\s*\/?>|<\/\s*(?:p|li|div|h[1-6])\s*>/gi, "\n");
  return decodeEntities(withoutTags(withBreaks))
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line !== "")
    .join("\n");
}

export function oneLine(value: string): string {
  return plainText(value).replace(/\n+/g, " ");
}

const unreadElements = ["script", "style", "noscript", "template", "svg", "iframe", "nav", "head"];

/** What a person reads on the page, cut at `maxLength` */
export function pageText(html: string, maxLength: number): string {
  return plainText(withoutElements(html, unreadElements)).slice(0, maxLength);
}
