import { readCapped } from "../http/cappedBody";
import { CodedHttpException } from "../http/errors";

/** Stops once over `maxMegabytes` (`storage.max_upload_mb`) */
export async function readUpload(request: Request, maxMegabytes: number): Promise<Uint8Array> {
  const bytes = await readCapped(request, maxMegabytes * 1024 * 1024, () => new CodedHttpException(413, "image_too_large", `The file is larger than ${maxMegabytes} MB`));
  if (bytes.byteLength === 0) {
    throw new CodedHttpException(400, "validation_failed", "Send the image file as the request body");
  }
  return bytes;
}
