/** Umlauts stay ("Kuchen" is not "Küchen"), ß becomes ss, other accents drop */
export function foldText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/([aou])\u0308/g, "$1\uE000")
    .replace(/\p{M}/gu, "")
    .replaceAll("\uE000", "\u0308")
    .normalize("NFC")
    .replaceAll("ß", "ss");
}

/** Ignores outer spaces (phone keyboards add one). Empty matches all. */
export function textSearch(typed: string): (...texts: string[]) => boolean {
  const searched = foldText(typed).trim();
  return (...texts) => searched === "" || texts.some((text) => foldText(text).includes(searched));
}
