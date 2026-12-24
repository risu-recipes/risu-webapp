/**
 * Lower case, accents dropped except the German umlauts (ä, ö, ü change the word: "Kuchen" is not "Küchen") and
 * ß written ss, so "jalapeño", "Crème fraîche" and "Fuß"/"Fuss" meet their names however they are typed.
 */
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

/**
 * Whether a text has what someone typed into a search field, however it is typed (see `foldText`; spaces around it do not
 * count, as phone keyboards add one). Nothing typed is in every text.
 */
export function textSearch(typed: string): (...texts: string[]) => boolean {
  const searched = foldText(typed).trim();
  return (...texts) => searched === "" || texts.some((text) => foldText(text).includes(searched));
}
