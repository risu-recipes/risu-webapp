import type { PassThrough } from "node:stream";
import { Buffer } from "node:buffer";
import { Readable } from "node:stream";
import yazl from "yazl";

export interface ZipFileEntry {
  path: string;
  /** Opened only when the zip reaches the entry, so a large export never holds more than one file open; null writes an empty file */
  open: () => Promise<ReadableStream<Uint8Array> | null>;
}

/**
 * A zip that is written while it is read: `documents` are compressed, `files` (pictures, already compressed) are
 * stored as they are. Nothing but the documents is held in memory. A file that fails to open or breaks off while
 * it is read ends the download with that error.
 */
export function zipStream(documents: { path: string; text: string }[], files: ZipFileEntry[]): ReadableStream<Uint8Array> {
  const zip = new yazl.ZipFile();
  const output = zip.outputStream as PassThrough;
  // yazl neither listens for errors of the sources it pipes nor has a listener of its own: without these an
  // unreadable picture would crash the process or leave the download hanging
  const fail = (error: unknown) => {
    if (!output.destroyed) output.destroy(error instanceof Error ? error : new Error(String(error)));
  };
  zip.on("error", fail);
  for (const document of documents) {
    zip.addBuffer(Buffer.from(document.text, "utf8"), document.path);
  }
  for (const file of files) {
    zip.addReadStreamLazy(file.path, { compress: false }, (done) => {
      file.open().then(
        (stream) => {
          const source = stream ? Readable.fromWeb(stream as never) : Readable.from([]);
          source.on("error", fail);
          done(null, source);
        },
        (error: unknown) => done(error, Readable.from([]))
      );
    });
  }
  zip.end();
  return Readable.toWeb(output) as ReadableStream<Uint8Array>;
}
