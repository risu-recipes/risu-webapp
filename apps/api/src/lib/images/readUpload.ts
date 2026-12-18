import { CodedHttpException } from "../http/errors";

/** The raw body of an upload request; stops reading as soon as it is over `maxMegabytes` (`storage.max_upload_mb`) */
export async function readUpload(request: Request, maxMegabytes: number): Promise<Uint8Array> {
  const maxUploadBytes = maxMegabytes * 1024 * 1024;
  const tooLarge = () => new CodedHttpException(413, "image_too_large", `The file is larger than ${maxMegabytes} MB`);
  const declared = Number(request.headers.get("content-length"));
  if (declared > maxUploadBytes) {
    throw tooLarge();
  }
  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = request.body?.getReader();
  for (;;) {
    if (!reader) {
      break;
    }
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    length += value.byteLength;
    if (length > maxUploadBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  if (length === 0) {
    throw new CodedHttpException(400, "validation_failed", "Send the image file as the request body");
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
