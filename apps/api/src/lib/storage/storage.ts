export interface StoredObject {
  body: ReadableStream<Uint8Array>;
  size: number;
  contentType: string;
}

/**
 * Where files live. Keys are relative paths with "/" separators (see keys.ts), so a later
 * S3 backend can use them as object keys unchanged.
 */
export interface Storage {
  /** Writes or replaces the object; the file never shows up half written */
  put: (key: string, bytes: Uint8Array, contentType: string) => Promise<void>;
  /** The object, or null when there is none */
  get: (key: string) => Promise<StoredObject | null>;
  exists: (key: string) => Promise<boolean>;
  /** Removes one object; a missing one is not an error */
  delete: (key: string) => Promise<void>;
  /** Removes a whole folder such as recipes/<id> and everything below it; a missing one is not an error */
  deletePrefix: (prefix: string) => Promise<void>;
}
