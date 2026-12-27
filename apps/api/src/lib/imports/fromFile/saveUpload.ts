import { rm } from "node:fs/promises";
import { dirname } from "node:path";
import { cappedChunks, declaredSize } from "../../http/cappedBody";
import { CodedHttpException } from "../../http/errors";
import { assertRoomFor } from "../../storage/freeSpace";

/** Stops over `maxMegabytes` (`storage.max_import_mb`, named in the error) or on a nearly full disk; returns size */
export async function saveUpload(request: Request, path: string, maxMegabytes: number): Promise<number> {
  const tooLarge = () => new CodedHttpException(413, "import_too_large", `The file is larger than ${maxMegabytes} MB`);
  const dir = dirname(path);
  const sink = Bun.file(path).writer();
  let length = 0;
  try {
    for await (const chunk of cappedChunks(request, maxMegabytes * 1024 * 1024, tooLarge)) {
      // Reserve the declared remainder, as other uploads arrive too
      assertRoomFor(Math.max(declaredSize(request) - length, chunk.byteLength), dir);
      length += chunk.byteLength;
      // Await: `flush` does not report failed writes
      await sink.write(chunk);
      await sink.flush();
    }
  } catch (error) {
    // Closing may fail for the same reason as the write, which is reported already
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
