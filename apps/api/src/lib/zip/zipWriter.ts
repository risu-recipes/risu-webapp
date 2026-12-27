import type { PassThrough } from "node:stream";
import { Buffer } from "node:buffer";
import { Readable } from "node:stream";
import yazl from "yazl";

export interface ZipFileEntry {
  path: string;
  /** Opened lazily, so only one file is open at a time; null writes an empty file */
  open: () => Promise<ReadableStream<Uint8Array> | null>;
}

/** Streamed; `files` (pictures) are stored uncompressed. A failing file errors the download. */
export function zipStream(documents: { path: string; text: string }[], files: ZipFileEntry[]): ReadableStream<Uint8Array> {
  const zip = new yazl.ZipFile();
  const output = zip.outputStream as PassThrough;
  // yazl does not handle source errors: without this an unreadable picture crashes or hangs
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
