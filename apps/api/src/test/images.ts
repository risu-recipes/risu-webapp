import sharp from "sharp";

/** A JPEG of `width` x `height` with GPS coordinates and, optionally, an EXIF orientation */
export async function photoWithGps(width = 200, height = 100, orientation?: number): Promise<Uint8Array> {
  const buffer = await sharp({ create: { width, height, channels: 3, background: { r: 200, g: 80, b: 40 } } })
    .jpeg()
    .withExif({
      IFD0: { Make: "TestCam" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "0/1 7/1 0/1" },
    })
    .withMetadata(orientation ? { orientation } : {})
    .toBuffer();
  return new Uint8Array(buffer);
}

export async function pngOf(width: number, height: number): Promise<Uint8Array> {
  const buffer = await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 255, alpha: 1 } } }).png().toBuffer();
  return new Uint8Array(buffer);
}

export async function metadataOf(bytes: Uint8Array) {
  return sharp(bytes).metadata();
}
