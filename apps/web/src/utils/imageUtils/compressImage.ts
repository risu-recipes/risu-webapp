import { i18n } from "../../i18n/i18n";

const FULL_MAX_SIDE = 800;
const FULL_MAX_BYTES = 500_000;
const FULL_QUALITY = 0.8;
const AVATAR_MAX_SIDE = 256;
const AVATAR_MAX_BYTES = 100_000;
const MIN_QUALITY = 0.4;
const QUALITY_STEP = 0.1;

/** Scales the size down to fit the longer side into `max`; never scales up. */
export function fitWithin(
  width: number,
  height: number,
  max: number
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** The qualities to try in order, from `start` down to the minimum. */
export function qualitySteps(start: number): number[] {
  const steps: number[] = [];
  for (let quality = start; quality >= MIN_QUALITY - 1e-9; quality -= QUALITY_STEP) {
    steps.push(Math.round(quality * 100) / 100);
  }
  return steps;
}

type PhotoFormat = "image/webp" | "image/jpeg";

const WEBP: PhotoFormat = "image/webp";
const JPEG: PhotoFormat = "image/jpeg";

/**
 * The format to encode in: WebP, unless the browser handed back something else
 * for it (WebKit can't encode WebP from a canvas and silently returns PNG).
 */
export function resolveFormat(requested: PhotoFormat, producedType: string): PhotoFormat {
  return requested === WEBP && producedType !== WEBP ? JPEG : requested;
}

function canvasToBlob(canvas: HTMLCanvasElement, format: PhotoFormat, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(i18n.t("editor:photo.errors.convertFailed")))),
      format,
      quality
    );
  });
}

/**
 * Encodes the canvas as WebP, or as JPEG where WebP isn't available, lowering
 * the quality until the result is at most `maxBytes`.
 */
export async function encodeCanvas(
  canvas: HTMLCanvasElement,
  quality: number,
  maxBytes: number
): Promise<Blob> {
  let format = WEBP;
  for (const step of qualitySteps(quality)) {
    let blob = await canvasToBlob(canvas, format, step);
    const resolved = resolveFormat(format, blob.type);
    if (resolved !== format) {
      format = resolved;
      blob = await canvasToBlob(canvas, format, step);
    }
    if (blob.size <= maxBytes) return blob;
  }
  throw new Error(i18n.t("editor:photo.errors.tooLarge"));
}

/** Decodes the file, applying its EXIF orientation where the browser lets us ask for it. */
async function decodeImage(file: File): Promise<ImageBitmap> {
  try {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      return await createImageBitmap(file);
    }
  } catch {
    throw new Error(i18n.t("editor:photo.errors.unreadable"));
  }
}

/** Draws the source scaled down to `maxSide` onto a white canvas (JPEG has no alpha). */
function drawScaled(source: ImageBitmap, maxSide: number): HTMLCanvasElement {
  const { width, height } = fitWithin(source.width, source.height, maxSide);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error(i18n.t("editor:photo.errors.processFailed"));
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  return canvas;
}

async function compressImage(file: File, maxSide: number, quality: number, maxBytes: number): Promise<Blob> {
  // Some phones hand over photos without a type; decoding decides for those
  if (file.type && !file.type.startsWith("image/")) {
    throw new Error(i18n.t("editor:photo.errors.notAnImage"));
  }
  const bitmap = await decodeImage(file);
  let canvas: HTMLCanvasElement;
  try {
    canvas = drawScaled(bitmap, maxSide);
  } finally {
    bitmap.close();
  }
  return encodeCanvas(canvas, quality, maxBytes);
}

/**
 * The photo to upload, scaled down and compressed to a WebP or JPEG. The server makes the small
 * size for lists itself.
 */
export function compressRecipePhoto(file: File): Promise<Blob> {
  return compressImage(file, FULL_MAX_SIDE, FULL_QUALITY, FULL_MAX_BYTES);
}

/** The avatar to upload: at most 256 pixels on the longer side, which is all the app ever shows */
export function compressAvatar(file: File): Promise<Blob> {
  return compressImage(file, AVATAR_MAX_SIDE, FULL_QUALITY, AVATAR_MAX_BYTES);
}
