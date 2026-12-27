import type { ImageRef } from "../storage/keys";
import sharp from "sharp";
import { CodedHttpException } from "../http/errors";

/** Against decompression bombs: a small file can decode to a huge bitmap */
export const maxInputPixels = 50_000_000;
/** Baseline JPEG shrinks while read; others decode whole (49 MP GIF or PNG took 0.5 GB) */
export const maxWholeDecodePixels = 25_000_000;

type Variant = ImageRef["kind"];

const sizes: Record<Variant, { width: number; height: number; fit: "inside" | "cover" }> = {
  "cover": { width: 800, height: 800, fit: "inside" },
  "cover-thumb": { width: 320, height: 320, fit: "inside" },
  "step": { width: 800, height: 800, fit: "inside" },
  "avatar": { width: 256, height: 256, fit: "cover" },
  "collection-cover": { width: 800, height: 800, fit: "inside" },
  "collection-cover-thumb": { width: 320, height: 320, fit: "inside" },
};

// What browsers and phones send; SVG and PDF are left out because they are documents, not photos
const acceptedFormats = new Set(["jpeg", "png", "webp", "gif", "avif", "heif", "tiff"]);

const unsupported = () => new CodedHttpException(415, "unsupported_image", "The file is not a supported image (JPEG, PNG, WebP, GIF, AVIF or TIFF)");

/** Applies EXIF orientation and drops all metadata (GPS included) */
export function processImage(input: Uint8Array, variant: Variant): Promise<Uint8Array> {
  return inTurn(() => convert(input, variant));
}

/** Thumbnail comes from the result, so the upload is decoded once */
export async function processWithThumb(input: Uint8Array, variant: Variant, thumbVariant: Variant): Promise<[Uint8Array, Uint8Array]> {
  const picture = await processImage(input, variant);
  return [picture, await processImage(picture, thumbVariant)];
}

let lastInLine: Promise<unknown> = Promise.resolve();

/** One at a time: decoding takes hundreds of MB */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = lastInLine.then(work, work);
  lastInLine = turn.catch(() => {});
  return turn;
}

async function convert(input: Uint8Array, variant: Variant): Promise<Uint8Array> {
  const size = sizes[variant];
  try {
    const source = sharp(input, { limitInputPixels: maxInputPixels, failOn: "error" });
    const { format, width, height, isProgressive } = await source.metadata();
    if (!format || !acceptedFormats.has(format) || !width || !height) {
      throw unsupported();
    }
    if (width * height > (format === "jpeg" && !isProgressive ? maxInputPixels : maxWholeDecodePixels)) {
      throw new CodedHttpException(413, "image_too_large", "The image has too many pixels");
    }
    // sharp writes no metadata unless asked to, so nothing of the original survives
    const output = await source
      .rotate()
      .resize({ width: size.width, height: size.height, fit: size.fit, withoutEnlargement: variant !== "avatar" })
      .webp({ quality: variant === "cover-thumb" || variant === "collection-cover-thumb" ? 75 : 80 })
      .toBuffer();
    return new Uint8Array(output);
  } catch (error) {
    if (error instanceof CodedHttpException) {
      throw error;
    }
    if (error instanceof Error && error.message.includes("pixel limit")) {
      throw new CodedHttpException(413, "image_too_large", "The image has too many pixels");
    }
    throw unsupported();
  }
}
