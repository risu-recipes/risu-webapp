import type { Entry, ZipFile } from "yauzl";
import { Buffer } from "node:buffer";
import yauzl from "yauzl";

/** Why a zip was refused: it is damaged, or it unpacks to more than the budget allows, or a name could leave a folder */
export type ZipErrorCode = "damaged" | "too_many_entries" | "too_large" | "unsafe_name";

export class ZipError extends Error {
  constructor(readonly code: ZipErrorCode, message: string) {
    super(message);
    this.name = "ZipError";
  }
}

/** Shared by all zips of an upload, nested included, so a zip bomb runs out before unpacking */
export interface ZipBudget {
  entries: number;
  bytes: number;
}

export interface ZipEntryInfo {
  /** Always with `/` */
  name: string;
  size: number;
}

export interface ZipArchive {
  /** Files only, in zip order */
  entries: ZipEntryInfo[];
  /** What opening the zip took from the budget, folders included; opening it again needs as much */
  spent: ZipBudget;
  has: (name: string) => boolean;
  /** Larger than `maxBytes` is refused before unpacking */
  read: (name: string, maxBytes: number) => Promise<Uint8Array>;
  close: () => void;
}

/** Absolute paths, drive letters and `..` could point outside a folder if a name were used as a path */
export function isSafeEntryName(name: string): boolean {
  if (name === "" || name.includes("\0") || name.includes("\\") || name.startsWith("/") || /^[a-z]:/i.test(name)) {
    return false;
  }
  return !name.split("/").includes("..");
}

function damaged(error: unknown): ZipError {
  const message = error instanceof Error ? error.message : "The zip file is damaged";
  // yauzl's own name check messages
  return /absolute path|relative path|in fileName/i.test(message) ? new ZipError("unsafe_name", message) : new ZipError("damaged", message);
}

function opened(source: string | Uint8Array): Promise<ZipFile> {
  // Windows zips may use backslashes; yauzl converts them (strictFileNames off)
  const options = { lazyEntries: true, autoClose: false, validateEntrySizes: true, strictFileNames: false, decodeStrings: true };
  return new Promise((resolve, reject) => {
    const done = (error: Error | null, zip?: ZipFile) => (error || !zip ? reject(damaged(error)) : resolve(zip));
    if (typeof source === "string") {
      yauzl.open(source, options, done);
    } else {
      yauzl.fromBuffer(Buffer.from(source.buffer, source.byteOffset, source.byteLength), options, done);
    }
  });
}

function listEntries(zip: ZipFile, budget: ZipBudget): Promise<{ entries: Map<string, Entry>; spent: ZipBudget }> {
  return new Promise((resolve, reject) => {
    const entries = new Map<string, Entry>();
    const spent: ZipBudget = { entries: 0, bytes: 0 };
    const fail = (error: ZipError) => {
      zip.close();
      reject(error);
    };
    if (zip.entryCount > budget.entries) {
      fail(new ZipError("too_many_entries", "The zip has too many entries"));
      return;
    }
    zip.on("error", (error: unknown) => fail(damaged(error)));
    zip.on("entry", (entry: Entry) => {
      const name = entry.fileName;
      if (!isSafeEntryName(name)) {
        fail(new ZipError("unsafe_name", `Unsafe name in the zip: ${JSON.stringify(name.slice(0, 100))}`));
        return;
      }
      budget.entries -= 1;
      budget.bytes -= entry.uncompressedSize;
      spent.entries += 1;
      spent.bytes += entry.uncompressedSize;
      if (budget.entries < 0) {
        fail(new ZipError("too_many_entries", "The zip has too many entries"));
        return;
      }
      if (budget.bytes < 0) {
        fail(new ZipError("too_large", "The zip unpacks to more than the server allows"));
        return;
      }
      if (!name.endsWith("/")) {
        entries.set(name, entry);
      }
      zip.readEntry();
    });
    zip.on("end", () => resolve({ entries, spent }));
    zip.readEntry();
  });
}

function readEntry(zip: ZipFile, entry: Entry, maxBytes: number): Promise<Uint8Array> {
  if (entry.uncompressedSize > maxBytes) {
    return Promise.reject(new ZipError("too_large", "The entry is larger than the server reads"));
  }
  return new Promise((resolve, reject) => {
    zip.openReadStream(entry, (error, stream) => {
      if (error || !stream) {
        reject(damaged(error));
        return;
      }
      const chunks: Buffer[] = [];
      let length = 0;
      stream.on("data", (chunk: Buffer) => {
        length += chunk.byteLength;
        // Second line of defence behind validateEntrySizes
        if (length > maxBytes) {
          stream.destroy(new ZipError("too_large", "The entry is larger than the server reads"));
          return;
        }
        chunks.push(chunk);
      });
      stream.on("error", (streamError) => reject(streamError instanceof ZipError ? streamError : damaged(streamError)));
      stream.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks, length))));
    });
  });
}

/** Path or bytes of a nested zip; throws ZipError */
export async function openZip(source: string | Uint8Array, budget: ZipBudget): Promise<ZipArchive> {
  const zip = await opened(source);
  const { entries, spent } = await listEntries(zip, budget);
  return {
    entries: [...entries].map(([name, entry]) => ({ name, size: entry.uncompressedSize })),
    spent,
    has: (name) => entries.has(name),
    read: (name, maxBytes) => {
      const entry = entries.get(name);
      return entry ? readEntry(zip, entry, maxBytes) : Promise.reject(new ZipError("damaged", `No entry ${name}`));
    },
    close: () => zip.close(),
  };
}

/** A local file header, or an empty zip's end record */
export function looksLikeZip(head: Uint8Array): boolean {
  return head[0] === 0x50 && head[1] === 0x4B && ((head[2] === 0x03 && head[3] === 0x04) || (head[2] === 0x05 && head[3] === 0x06));
}
