/** Escapes `\`, `%` and `_` for a LIKE pattern used with `escape '\'`, so they match literally (`_` is common in usernames) */
export function escapeLike(text: string): string {
  return text.replaceAll(/[\\%_]/g, (char) => `\\${char}`);
}
