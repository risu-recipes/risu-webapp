/** With more text around it, the text is the recipe and the link only its source */
const maxWordsLength = 300;

/** "Look at https://a.test/soup." A bracket stays when the link opened it, as in /Soup_(dish) */
function withoutSentenceEnd(link: string): string {
  const trimmed = link.replace(/[.,;:!?'*\]]+$/, "");
  return trimmed.endsWith(")") && !trimmed.includes("(") ? withoutSentenceEnd(trimmed.slice(0, -1)) : trimmed;
}

/** The one link of a text that is not much more than it */
export function linkIn(text: string): string | undefined {
  const links = text.match(/https?:\/\/[^\s<>"]+/gi) ?? [];
  if (links.length !== 1) {
    return undefined;
  }
  const link = withoutSentenceEnd(links[0]!);
  return text.length - link.length <= maxWordsLength ? link : undefined;
}
