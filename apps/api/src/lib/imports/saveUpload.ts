import { rm } from "node:fs/promises";
import { CodedHttpException } from "../http/errors";

/**
 * Streams the request body into `path`, chunk by chunk, and stops as soon as it is over `maxMegabytes`
 * (`storage.max_import_mb`); the error names that limit. Returns the size.
 */
export async function saveUpload(request: Request, path: string, maxMegabytes: number): Promise<number> {
  const maxBytes = maxMegabytes * 1024 * 1024;
  const tooLarge = () => new CodedHttpException(413, "import_too_large", `The file is larger than ${maxMegabytes} MB`);
  if (Number(request.headers.get("content-length")) > maxBytes) {
    throw tooLarge();
  }
  const reader = request.body?.getReader();
  const sink = Bun.file(path).writer();
  let length = 0;
  try {
    for (;;) {
      if (!reader) {
        break;
      }
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw tooLarge();
      }
      sink.write(value);
      await sink.flush();
    }
  } catch (error) {
    await sink.end();
    await rm(path, { force: true });
    throw error;
  }
  await sink.end();
  if (length === 0) {
    await rm(path, { force: true });
    throw new CodedHttpException(400, "validation_failed", "Send the file as the request body");
  }
  return length;
}
