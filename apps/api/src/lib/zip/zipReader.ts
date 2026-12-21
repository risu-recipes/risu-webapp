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

/**
 * What all zips of one upload may unpack to together, nested ones included (a zip of zips counts its inner entries
 * too). Both counts go down as zips are opened, so a zip bomb runs out of budget before anything is unpacked.
 */
export interface ZipBudget {
  entries: number;
  bytes: number;
}

export interface ZipEntryInfo {
  /** The path inside the zip, always with `/` */
  name: string;
  size: number;
}

export interface ZipArchive {
  /** Files only, in the order of the zip; folders are left out */
  entries: ZipEntryInfo[];
  /** What opening it took from the budget: every entry of the zip, folders included, and their sizes. Opening it again needs as much */
  spent: ZipBudget;
  has: (name: string) => boolean;
  /** The bytes of one entry; refuses an entry larger than `maxBytes` before unpacking it */
  read: (name: string, maxBytes: number) => Promise<Uint8Array>;
  close: () => void;
}

/** Absolute paths, drive letters and `..` could point outside a folder if a name were ever used as a path */
export function isSafeEntryName(name: string): boolean {
  if (name === "" || name.includes("\0") || name.includes("\\") || name.startsWith("/") || /^[a-z]:/i.test(name)) {
    return false;
  }
  return !name.split("/").includes("..");
}

function damaged(error: unknown): ZipError {
  const message = error instanceof Error ? error.message : "The zip file is damaged";
  // yauzl's own name checks ("absolute path: /etc/passwd", "invalid relative path: ../x", "invalid characters in fileName")
  return /absolute path|relative path|in fileName/i.test(message) ? new ZipError("unsafe_name", message) : new ZipError("damaged", message);
}

function opened(source: string | Uint8Array): Promise<ZipFile> {
  // Zips made on Windows may separate folders with backslashes: yauzl turns them into slashes (strictFileNames off)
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

/** Every entry of the central directory, checked against the budget and for unsafe names, before anything is unpacked */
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
        // validateEntrySizes stops a stream that unpacks to more than it declared; this is the second line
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

/** Opens a zip (a file on disk, or the bytes of a zip inside another) within `budget`; throws a ZipError */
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

/** Whether the bytes start like a zip (a local file header, or the end record of an empty zip) */
export function looksLikeZip(head: Uint8Array): boolean {
  return head[0] === 0x50 && head[1] === 0x4B && ((head[2] === 0x03 && head[3] === 0x04) || (head[2] === 0x05 && head[3] === 0x06));
}
