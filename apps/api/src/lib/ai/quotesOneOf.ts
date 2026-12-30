/** Long enough that a match is no coincidence, such as a name of a field */
const quoteLength = 20;
const minLength = 4;
/** Part of a photo or PDF */
const encodedFile = /[\w+/]{60}/;

/** Whether a provider's message repeats part of the texts or files it was sent */
export function quotesOneOf(texts: readonly string[], message: string): boolean {
  if (encodedFile.test(message)) {
    return true;
  }
  const pieces = Array.from({ length: Math.max(0, message.length - quoteLength + 1) }, (_, start) => message.slice(start, start + quoteLength));
  return texts.some((text) => (text.length < quoteLength ? text.length >= minLength && message.includes(text) : pieces.some((piece) => text.includes(piece))));
}
