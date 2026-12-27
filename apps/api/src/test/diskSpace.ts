import fs from "node:fs";
import { spyOn } from "bun:test";

const mb = 1024 * 1024;

/** Fakes free space on a 10 GB volume; call mockRestore on the result when done */
export function pretendFreeSpace(megabytes: number | (() => number)) {
  const free = () => (typeof megabytes === "function" ? megabytes() : megabytes);
  return spyOn(fs, "statfsSync").mockImplementation((() => ({ bsize: mb, blocks: 10_000, bavail: free() })) as unknown as typeof fs.statfsSync);
}
