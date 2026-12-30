import { Buffer } from "node:buffer";

type WithBody = Pick<Request | Response, "body" | "headers">;

/** What the sender says the body has, in bytes; 0 when it says nothing */
export const declaredSize = (source: WithBody): number => Number(source.headers.get("content-length")) || 0;

/** Throws `tooLarge()` once over `maxBytes`, declared or counted; the rest is never read */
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
    // Do not await: a sender that has gone away may never settle
    reader.cancel().catch(() => {});
  }
}

export async function readCapped(source: WithBody, maxBytes: number, tooLarge: () => Error): Promise<Uint8Array> {
  return new Uint8Array(Buffer.concat(await Array.fromAsync(cappedChunks(source, maxBytes, tooLarge))));
}

/** Backpressure from the reader; stops reading when it goes away */
export function cappedStream(source: WithBody, maxBytes: number, tooLarge: () => Error): ReadableStream<Uint8Array> {
  const chunks = cappedChunks(source, maxBytes, tooLarge);
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await chunks.next();
      if (done) {
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
    async cancel() {
      await chunks.return(undefined);
    },
  });
}
