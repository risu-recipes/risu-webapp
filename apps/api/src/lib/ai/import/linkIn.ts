/** With more text around it, the text is the recipe and the link only its source */
const maxWordsLength = 300;

/** The one link of a text that is not much more than it */
export function linkIn(text: string): string | undefined {
  const links = text.match(/https?:\/\/[^\s<>"]+/gi) ?? [];
  return links.length === 1 && text.length - links[0].length <= maxWordsLength ? links[0] : undefined;
}
