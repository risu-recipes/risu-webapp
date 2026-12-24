import type { ZipArchive, ZipBudget } from "../../zip/zipReader";
import { Buffer } from "node:buffer";
import { open } from "node:fs/promises";
import { looksLikeZip, openZip } from "../../zip/zipReader";

/** How much of an upload is read, besides the size of the upload itself */
export interface ImportLimits {
  /** Largest JSON document or web page read whole */
  documentBytes: number;
  /** Largest picture: the image upload limit (`storage.max_upload_mb`) */
  pictureBytes: number;
  /** Largest zip inside the zip (Tandoor puts one per recipe) */
  nestedZipBytes: number;
  /** What all zips of the upload may unpack to together */
  budget: ZipBudget;
}

/** The uploaded file as the format modules see it: a zip with its entries, or a single document */
export interface ImportFile {
  /** The name the file had on the person's device */
  name: string;
  /** Lower case, without the dot; "" without one */
  extension: string;
  size: number;
  /** Set when the file is a zip */
  zip: ZipArchive | null;
  /** The first bytes, to tell a gzip or an HTML page from JSON */
  head: Uint8Array;
  limits: ImportLimits;
  /** The whole file as text (not for zips); throws when it is larger than `documentBytes` */
  text: () => Promise<string>;
  /** The file parsed as JSON, or undefined when it is not JSON; read once */
  json: () => Promise<unknown>;
  /** The whole file (not for zips) */
  bytes: () => Promise<Uint8Array>;
  /** An entry of the zip parsed as JSON, or undefined when it is missing, too large or not JSON; read once */
  entryJson: (name: string) => Promise<unknown>;
  close: () => void;
}

export class DocumentTooLargeError extends Error {
  constructor() {
    super("The document is larger than the server reads");
    this.name = "DocumentTooLargeError";
  }
}

/** Text of a file that may start with a byte order mark */
export function decodeText(bytes: Uint8Array): string {
  return new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function memo<T>(load: () => Promise<T>): () => Promise<T> {
  let value: Promise<T> | undefined;
  return () => (value ??= load());
}

async function readHead(path: string, length: number): Promise<Uint8Array> {
  const handle = await open(path, "r");
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);
    return new Uint8Array(buffer.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}

/** Opens the upload at `path`; a zip is listed (and checked against the budget) right away. Throws a ZipError */
export async function openImportFile(path: string, name: string, limits: ImportLimits): Promise<ImportFile> {
  const size = Bun.file(path).size;
  const head = await readHead(path, 4096);
  const zip = looksLikeZip(head) ? await openZip(path, limits.budget) : null;
  const extension = /\.([^./\\]+)$/.exec(name)?.[1]?.toLowerCase() ?? "";
  const bytes = memo(async () => {
    if (size > limits.documentBytes) {
      throw new DocumentTooLargeError();
    }
    return new Uint8Array(await Bun.file(path).arrayBuffer());
  });
  const text = memo(async () => decodeText(await bytes()));
  const entries = new Map<string, Promise<unknown>>();
  return {
    name,
    extension,
    size,
    zip,
    head,
    limits,
    bytes,
    text,
    json: memo(async () => (zip ? undefined : parseJson(await text().catch(() => "")))),
    entryJson: (entry) => {
      let parsed = entries.get(entry);
      if (!parsed) {
        parsed = zip && zip.has(entry) ? zip.read(entry, limits.documentBytes).then((data) => parseJson(decodeText(data)), () => undefined) : Promise.resolve(undefined);
        entries.set(entry, parsed);
      }
      return parsed;
    },
    close: () => zip?.close(),
  };
}
