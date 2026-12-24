import { describe, expect, it, vi } from "vitest";
import { compressAvatar, compressRecipePhoto, encodeCanvas, fitWithin, qualitySteps, resolveFormat } from "./compressImage";

describe("fitWithin", () => {
  it("scales the longer side down to the maximum, keeping the ratio", () => {
    expect(fitWithin(4000, 3000, 800)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(3000, 4000, 800)).toEqual({ width: 600, height: 800 });
  });

  it("never scales up", () => {
    expect(fitWithin(300, 200, 800)).toEqual({ width: 300, height: 200 });
  });

  it("keeps at least one pixel per side", () => {
    expect(fitWithin(10000, 1, 100)).toEqual({ width: 100, height: 1 });
  });
});

describe("qualitySteps", () => {
  it("steps down from the start to the minimum", () => {
    expect(qualitySteps(0.8)).toEqual([0.8, 0.7, 0.6, 0.5, 0.4]);
    expect(qualitySteps(0.75)).toEqual([0.75, 0.65, 0.55, 0.45]);
  });
});

describe("resolveFormat", () => {
  it("keeps WebP when the browser produced it", () => {
    expect(resolveFormat("image/webp", "image/webp")).toBe("image/webp");
  });

  it("falls back to JPEG when the browser silently returned PNG", () => {
    expect(resolveFormat("image/webp", "image/png")).toBe("image/jpeg");
  });

  it("keeps JPEG", () => {
    expect(resolveFormat("image/jpeg", "image/jpeg")).toBe("image/jpeg");
  });
});

/** A canvas whose toBlob answers with a blob of the given type and size per call. */
function fakeCanvas(encode: (type: string, quality: number) => { type: string; size: number } | null) {
  const toBlob = vi.fn((callback: BlobCallback, type?: string, quality?: number) => {
    const result = encode(type ?? "", quality ?? 0);
    callback(result && new Blob(["x".repeat(result.size)], { type: result.type }));
  });
  return { canvas: { toBlob } as unknown as HTMLCanvasElement, toBlob };
}

describe("encodeCanvas", () => {
  it("returns the first WebP that fits", async () => {
    const { canvas, toBlob } = fakeCanvas((type, quality) => ({ type, size: quality >= 0.7 ? 900 : 100 }));
    const blob = await encodeCanvas(canvas, 0.8, 500);
    expect(blob.type).toBe("image/webp");
    expect(blob.size).toBe(100);
    expect(toBlob.mock.calls.map((call) => call[2])).toEqual([0.8, 0.7, 0.6]);
  });

  it("retries as JPEG when the browser returns PNG for WebP, and stays with JPEG", async () => {
    const { canvas, toBlob } = fakeCanvas((type, quality) => ({
      type: type === "image/webp" ? "image/png" : type,
      size: quality > 0.7 ? 900 : 100,
    }));
    const blob = await encodeCanvas(canvas, 0.8, 500);
    expect(blob.type).toBe("image/jpeg");
    expect(toBlob.mock.calls.map((call) => [call[1], call[2]])).toEqual([
      ["image/webp", 0.8],
      ["image/jpeg", 0.8],
      ["image/jpeg", 0.7],
    ]);
  });

  it("fails when no quality fits", async () => {
    const { canvas } = fakeCanvas((type) => ({ type, size: 900 }));
    await expect(encodeCanvas(canvas, 0.8, 500)).rejects.toThrow("too large");
  });

  it("fails when the browser can't encode at all", async () => {
    const { canvas } = fakeCanvas(() => null);
    await expect(encodeCanvas(canvas, 0.8, 500)).rejects.toThrow("Could not convert");
  });
});

describe("compressRecipePhoto", () => {
  it("rejects files that are not images", async () => {
    const file = new File(["hello"], "note.txt", { type: "text/plain" });
    await expect(compressRecipePhoto(file)).rejects.toThrow("not an image");
  });
});

describe("compressAvatar", () => {
  it("rejects files that are not images", async () => {
    const file = new File(["hello"], "note.txt", { type: "text/plain" });
    await expect(compressAvatar(file)).rejects.toThrow("not an image");
  });
});
