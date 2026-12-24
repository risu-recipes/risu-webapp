/*
 * Reads the few parts of a web page the import needs. The page is untrusted and the server waits while it is read, so
 * every function goes through the text once: a regular expression like `<[^>]*>` starts over at each `<` that is never
 * closed, which takes minutes on a page of nothing but `<`.
 */

interface Tag {
  /** What stands between the name and the `>` */
  attributes: string;
  /** Where the text after the tag starts */
  end: number;
}

/** The next `<name ...>` from `start` on; undefined when there is none or it is never closed */
function nextTag(html: string, name: string, start: number): Tag | undefined {
  const opening = new RegExp(`<${name}(?=[\\s/>])`, "gi");
  opening.lastIndex = start;
  const match = opening.exec(html);
  const close = match ? html.indexOf(">", opening.lastIndex) : -1;
  return match && close !== -1 ? { attributes: html.slice(opening.lastIndex, close), end: close + 1 } : undefined;
}

/** The scripts of a page with their attributes; the text after one that is never closed is not read */
export function scriptsOf(html: string): { attributes: string; body: string }[] {
  const scripts: { attributes: string; body: string }[] = [];
  const closing = /<\/script\s*>/gi;
  let tag = nextTag(html, "script", 0);
  while (tag) {
    closing.lastIndex = tag.end;
    const close = closing.exec(html);
    if (!close) {
      break;
    }
    scripts.push({ attributes: tag.attributes, body: html.slice(tag.end, close.index) });
    tag = nextTag(html, "script", closing.lastIndex);
  }
  return scripts;
}

/** The `content` of the first `<meta>` whose `property` or `name` is `key` (in lower case), as written */
export function metaContentOf(html: string, key: string): string | undefined {
  for (let tag = nextTag(html, "meta", 0); tag; tag = nextTag(html, "meta", tag.end)) {
    const name = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag.attributes)?.[1];
    const content = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag.attributes);
    if (name?.toLowerCase() === key && content) {
      return content[1] ?? content[2];
    }
  }
  return undefined;
}

/** The language the page names on its `<html>` tag, as written ("en-US") */
export function pageLanguageOf(html: string): string | undefined {
  return /[\s"']lang\s*=\s*["']?([\w-]+)/i.exec(nextTag(html, "html", 0)?.attributes ?? "")?.[1];
}

/** The text without its tags; a `<` that is never closed stays */
export function withoutTags(text: string): string {
  let kept = "";
  let position = 0;
  for (;;) {
    const open = text.indexOf("<", position);
    const close = open === -1 ? -1 : text.indexOf(">", open);
    if (close === -1) {
      return kept + text.slice(position);
    }
    kept += text.slice(position, open);
    position = close + 1;
  }
}
