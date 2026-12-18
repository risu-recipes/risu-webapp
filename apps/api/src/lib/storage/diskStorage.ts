import type { Storage } from "./storage";
import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";

const contentTypes: Record<string, string> = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

export class InvalidKeyError extends Error {
  constructor(key: string) {
    super(`Invalid storage key: ${JSON.stringify(key)}`);
    this.name = "InvalidKeyError";
  }
}

/** The absolute path of a key inside root; throws for anything that could leave it */
export function resolveKey(root: string, key: string): string {
  const segments = key.split("/");
  const unsafe = key === "" || key.includes("\\") || key.includes("\0") ||
    segments.some((segment) => segment === "" || segment === "." || segment === "..");
  if (unsafe) {
    throw new InvalidKeyError(key);
  }
  const absoluteRoot = resolve(root);
  const path = resolve(absoluteRoot, ...segments);
  if (!path.startsWith(absoluteRoot + sep)) {
    throw new InvalidKeyError(key);
  }
  return path;
}

export function createDiskStorage(root: string): Storage {
  return {
    // The content type is not stored: it follows from the file extension when reading
    async put(key, bytes) {
      const path = resolveKey(root, key);
      await mkdir(dirname(path), { recursive: true });
      const temporary = `${path}.${randomUUID()}.tmp`;
      await Bun.write(temporary, bytes);
      await rename(temporary, path);
    },
    async get(key) {
      const file = Bun.file(resolveKey(root, key));
      if (!(await file.exists())) {
        return null;
      }
      return {
        body: file.stream(),
        size: file.size,
        contentType: contentTypes[extname(key).toLowerCase()] ?? "application/octet-stream",
      };
    },
    async exists(key) {
      const info = await stat(resolveKey(root, key)).catch(() => null);
      return info?.isFile() ?? false;
    },
    async delete(key) {
      await rm(resolveKey(root, key), { force: true });
    },
    async deletePrefix(prefix) {
      await rm(resolveKey(root, prefix), { recursive: true, force: true });
    },
  };
}
