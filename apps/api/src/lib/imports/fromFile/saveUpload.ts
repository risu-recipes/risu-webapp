import { rm } from "node:fs/promises";
import { dirname } from "node:path";
import { cappedChunks, declaredSize } from "../../http/cappedBody";
import { CodedHttpException } from "../../http/errors";
import { assertRoomFor } from "../../storage/freeSpace";

/**
 * Streams the request body into `path`, chunk by chunk, and stops as soon as it is over `maxMegabytes`
 * (`storage.max_import_mb`; the error names that limit) or the disk is nearly full. Returns the size.
 */
export async function saveUpload(request: Request, path: string, maxMegabytes: number): Promise<number> {
  const tooLarge = () => new CodedHttpException(413, "import_too_large", `The file is larger than ${maxMegabytes} MB`);
  const dir = dirname(path);
  const sink = Bun.file(path).writer();
  let length = 0;
  try {
    for await (const chunk of cappedChunks(request, maxMegabytes * 1024 * 1024, tooLarge)) {
      // Room for all that is still to come, as far as the request says how much; other uploads arrive at the same time
      assertRoomFor(Math.max(declaredSize(request) - length, chunk.byteLength), dir);
      length += chunk.byteLength;
      // Awaited: `flush` does not report a write that failed
      await sink.write(chunk);
      await sink.flush();
    }
  } catch (error) {
    // It may fail for the same reason, which is told already
    await Promise.resolve(sink.end()).catch(() => {});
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
