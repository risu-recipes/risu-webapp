import { describe, expect, it } from "bun:test";
import { openZip } from "./zipReader";
import { zipStream } from "./zipWriter";

const roomy = () => ({ entries: 1000, bytes: 10_000_000 });

function streamOf(text: string): ReadableStream<Uint8Array> {
  return new Blob([text]).stream();
}

/** A picture that sends a first chunk and then fails, as a file read that hits EACCES halfway would */
function brokenStream(): ReadableStream<Uint8Array> {
  let sent = false;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent) {
        controller.error(new Error("EACCES: permission denied"));
        return;
      }
      sent = true;
      controller.enqueue(new Uint8Array([1, 2, 3]));
    },
  });
}

async function readAll(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

describe("zipStream", () => {
  it("writes the documents and the files", async () => {
    const bytes = await readAll(zipStream([{ path: "a.json", text: "{}" }], [{ path: "b.txt", open: async () => streamOf("hello") }, { path: "c.txt", open: async () => null }]));
    const zip = await openZip(bytes, roomy());
    expect(zip.entries.map((entry) => entry.name)).toEqual(["a.json", "b.txt", "c.txt"]);
    expect(new TextDecoder().decode(await zip.read("b.txt", 100))).toBe("hello");
    zip.close();
  });

  it("ends the download with the error when a file breaks off while it is read", async () => {
    const unhandled: unknown[] = [];
    const onUncaught = (error: unknown) => unhandled.push(error);
    process.on("uncaughtException", onUncaught);
    try {
      const stream = zipStream([{ path: "a.json", text: "{}" }], [{ path: "b.jpg", open: async () => brokenStream() }, { path: "c.txt", open: async () => streamOf("never") }]);
      await expect(readAll(stream)).rejects.toThrow("EACCES");
      await new Promise((resolve) => setTimeout(resolve, 20));
    } finally {
      process.off("uncaughtException", onUncaught);
    }
    expect(unhandled).toEqual([]);
  });

  it("ends the download with the error when a file cannot be opened", async () => {
    const stream = zipStream([], [{ path: "b.jpg", open: () => Promise.reject(new Error("gone")) }]);
    await expect(readAll(stream)).rejects.toThrow("gone");
  });
});
