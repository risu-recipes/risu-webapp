import { Buffer } from "node:buffer";

type WithBody = Pick<Request | Response, "body" | "headers">;

/** What the sender says the body has, in bytes; 0 when it says nothing */
export const declaredSize = (source: WithBody): number => Number(source.headers.get("content-length")) || 0;

/**
 * The body of a request or an answer, chunk by chunk. Throws what `tooLarge` makes as soon as it is over `maxBytes`, by
 * its own word or by count; what is left is then never read.
 */
export async function* cappedChunks(source: WithBody, maxBytes: number, tooLarge: () => Error): AsyncGenerator<Uint8Array> {
  if (declaredSize(source) > maxBytes) {
    throw tooLarge();
  }
  const reader = source.body?.getReader();
  if (!reader) {
    return;
  }
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        return;
      }
      size += value.byteLength;
      if (size > maxBytes) {
        throw tooLarge();
      }
      yield value;
    }
  } finally {
    // Nothing to stop after the last chunk, and nobody waits for a sender that has gone away
    reader.cancel().catch(() => {});
  }
}

/** The whole body in memory, with the limit of `cappedChunks`; empty without a body */
export async function readCapped(source: WithBody, maxBytes: number, tooLarge: () => Error): Promise<Uint8Array> {
  return new Uint8Array(Buffer.concat(await Array.fromAsync(cappedChunks(source, maxBytes, tooLarge))));
}
