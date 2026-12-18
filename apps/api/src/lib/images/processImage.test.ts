import { Buffer } from "node:buffer";
import { describe, expect, it } from "bun:test";
import sharp from "sharp";
import { metadataOf, photoWithGps, pngOf } from "../../test/images";
import { processImage } from "./processImage";

const contains = (bytes: Uint8Array, text: string) => Buffer.from(bytes).includes(text);

describe("processImage", () => {
  it("makes WebP", async () => {
    const out = await processImage(await pngOf(100, 50), "cover");
    expect((await metadataOf(out)).format).toBe("webp");
  });

  it("strips EXIF, including the GPS position and camera make", async () => {
    const input = await photoWithGps();
    expect(contains(input, "Exif")).toBe(true);
    expect((await metadataOf(input)).exif).toBeDefined();
    for (const variant of ["cover", "cover-thumb", "step", "avatar"] as const) {
      const out = await processImage(input, variant);
      const metadata = await metadataOf(out);
      expect(metadata.exif).toBeUndefined();
      expect(metadata.icc).toBeUndefined();
      expect(contains(out, "Exif")).toBe(false);
      expect(contains(out, "TestCam")).toBe(false);
    }
  });

  it("applies the EXIF orientation before dropping it", async () => {
    const out = await metadataOf(await processImage(await photoWithGps(200, 100, 6), "cover"));
    expect([out.width, out.height]).toEqual([100, 200]);
    expect(out.orientation).toBeUndefined();
  });

  it("fits the long side: 800 for cover and step, 320 for the thumbnail", async () => {
    const input = await pngOf(2000, 1000);
    const size = async (variant: "cover" | "cover-thumb" | "step") => {
      const { width, height } = await metadataOf(await processImage(input, variant));
      return [width, height];
    };
    expect(await size("cover")).toEqual([800, 400]);
    expect(await size("step")).toEqual([800, 400]);
    expect(await size("cover-thumb")).toEqual([320, 160]);
  });

  it("never scales up, except that an avatar is always 256 by 256", async () => {
    const small = await metadataOf(await processImage(await pngOf(100, 50), "cover"));
    expect([small.width, small.height]).toEqual([100, 50]);
    const avatar = await metadataOf(await processImage(await pngOf(400, 200), "avatar"));
    expect([avatar.width, avatar.height]).toEqual([256, 256]);
  });

  it("rejects what is not an image", async () => {
    await expect(processImage(new TextEncoder().encode("hello, not an image"), "cover")).rejects.toMatchObject({ status: 415, code: "unsupported_image" });
  });

  it("rejects SVG, which is a document and not a photo", async () => {
    const svg = new TextEncoder().encode("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\"><rect width=\"10\" height=\"10\"/></svg>");
    await expect(processImage(svg, "cover")).rejects.toMatchObject({ code: "unsupported_image" });
  });

  it("rejects a truncated image", async () => {
    const input = await photoWithGps(400, 400);
    await expect(processImage(input.slice(0, 200), "cover")).rejects.toMatchObject({ code: "unsupported_image" });
  });

  it("rejects an image with too many pixels: a small file that would decode to a huge bitmap", async () => {
    const flat = await sharp(Buffer.alloc(8000 * 7000), { raw: { width: 8000, height: 7000, channels: 1 } }).png().toBuffer();
    expect(flat.byteLength).toBeLessThan(1_000_000);
    await expect(processImage(new Uint8Array(flat), "cover")).rejects.toMatchObject({ status: 413, code: "image_too_large" });
  });
});
