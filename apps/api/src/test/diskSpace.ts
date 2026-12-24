import fs from "node:fs";
import { spyOn } from "bun:test";

const mb = 1024 * 1024;

/**
 * Makes the server believe its volume (10 GB) has this much space left; a function is asked every time. Call
 * `mockRestore` on the result when done.
 */
export function pretendFreeSpace(megabytes: number | (() => number)) {
  const free = () => (typeof megabytes === "function" ? megabytes() : megabytes);
  return spyOn(fs, "statfsSync").mockImplementation((() => ({ bsize: mb, blocks: 10_000, bavail: free() })) as unknown as typeof fs.statfsSync);
}
