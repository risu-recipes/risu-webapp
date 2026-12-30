/* Untrusted input: single pass only, as regexes like `<[^>]*>` take minutes on unclosed `<` */

interface Tag {
  attributes: string;
  /** Where the text after the tag starts */
  end: number;
}

/** Undefined if none or unclosed */
function nextTag(html: string, name: string, start: number): Tag | undefined {
  const opening = new RegExp(`<${name}(?=[\\s/>])`, "gi");
  opening.lastIndex = start;
  const match = opening.exec(html);
  const close = match ? html.indexOf(">", opening.lastIndex) : -1;
  return match && close !== -1 ? { attributes: html.slice(opening.lastIndex, close), end: close + 1 } : undefined;
}

/** Text after an unclosed script is not read */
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

/** Drops these elements with all inside; the rest after an unclosed one is dropped too */
export function withoutElements(html: string, names: readonly string[]): string {
  const opening = new RegExp(`<(${names.join("|")})(?=[\\s/>])`, "gi");
  let kept = "";
  let position = 0;
  for (let match = opening.exec(html); match; match = opening.exec(html)) {
    kept += `${html.slice(position, match.index)} `;
    const closing = new RegExp(`</${match[1]}\\s*>`, "gi");
    closing.lastIndex = opening.lastIndex;
    if (!closing.test(html)) {
      return kept;
    }
    position = closing.lastIndex;
    opening.lastIndex = position;
  }
  return kept + html.slice(position);
}

/** `key` in lower case; value as written */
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

/** As written ("en-US") */
export function pageLanguageOf(html: string): string | undefined {
  return /[\s"']lang\s*=\s*["']?([\w-]+)/i.exec(nextTag(html, "html", 0)?.attributes ?? "")?.[1];
}

/** An unclosed `<` stays */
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
