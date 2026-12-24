import { describe, expect, it } from "bun:test";
import { readCapped } from "./cappedBody";

const tooLarge = () => new Error("too large");

/** A body of `chunks` chunks of 10 bytes that counts how many were asked for */
function countingBody(chunks: number) {
  const seen = { pulled: 0, cancelled: false };
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (seen.pulled === chunks) return controller.close();
      seen.pulled++;
      controller.enqueue(new Uint8Array(10).fill(seen.pulled));
    },
    cancel() {
      seen.cancelled = true;
    },
  }, { highWaterMark: 0 });
  return { seen, body };
}

describe("readCapped", () => {
  it("joins the chunks up to the limit", async () => {
    const { body } = countingBody(3);
    const bytes = await readCapped(new Response(body), 30, tooLarge);
    expect(bytes.byteLength).toBe(30);
    expect([bytes[0], bytes[10], bytes[29]]).toEqual([1, 2, 3]);
  });

  it("stops reading once it is over the limit", async () => {
    const { body, seen } = countingBody(100);
    await expect(readCapped(new Response(body), 25, tooLarge)).rejects.toThrow("too large");
    expect(seen).toEqual({ pulled: 3, cancelled: true });
  });

  it("refuses by the declared size before it reads anything", async () => {
    const { body, seen } = countingBody(3);
    await expect(readCapped(new Response(body, { headers: { "content-length": "1000" } }), 100, tooLarge)).rejects.toThrow("too large");
    expect(seen.pulled).toBe(0);
  });

  it("is empty without a body", async () => {
    expect((await readCapped(new Response(null), 10, tooLarge)).byteLength).toBe(0);
  });
});
