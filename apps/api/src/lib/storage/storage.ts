export interface StoredObject {
  body: ReadableStream<Uint8Array>;
  size: number;
  contentType: string;
}

/** Keys are relative "/" paths (see keys.ts), usable unchanged as S3 object keys later */
export interface Storage {
  /** The file never shows up half written */
  put: (key: string, bytes: Uint8Array, contentType: string) => Promise<void>;
  /** The object, or null when there is none */
  get: (key: string) => Promise<StoredObject | null>;
  /** Removes one object; a missing one is not an error */
  delete: (key: string) => Promise<void>;
  /** A missing one is not an error */
  deletePrefix: (prefix: string) => Promise<void>;
}
