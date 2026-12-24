import type { Hono } from "hono";
import type { AppEnv } from "../lib/auth/types";
import type { ImportFormatModule } from "../lib/imports/fromFile/formats/importFormat";
import type { ImportLimits } from "../lib/imports/fromFile/importFile";
import type { TestUser } from "./authHelpers";
import { Buffer } from "node:buffer";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import yazl from "yazl";
import { importFormatModules } from "../lib/imports/fromFile/formats/formats";
import { openImportFile } from "../lib/imports/fromFile/importFile";
import { openZip } from "../lib/zip/zipReader";
import { testOrigin } from "./authHelpers";

/** A zip in memory; a string entry is written as UTF-8, an object as JSON, and a name ending in `/` is a folder entry */
export async function zipOf(entries: Record<string, string | Uint8Array | object>): Promise<Uint8Array> {
  const zip = new yazl.ZipFile();
  for (const [name, content] of Object.entries(entries)) {
    if (name.endsWith("/")) {
      zip.addEmptyDirectory(name);
      continue;
    }
    const bytes = typeof content === "string" ? Buffer.from(content) : content instanceof Uint8Array ? Buffer.from(content) : Buffer.from(JSON.stringify(content));
    zip.addBuffer(bytes, name);
  }
  zip.end();
  const chunks: Buffer[] = [];
  for await (const chunk of zip.outputStream) {
    chunks.push(chunk as Buffer);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

/** Every entry of a zip in memory, by name */
export async function unzip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const zip = await openZip(bytes, { entries: 10_000, bytes: 500 * 1024 * 1024 });
  const result = new Map<string, Uint8Array>();
  for (const entry of zip.entries) {
    result.set(entry.name, await zip.read(entry.name, 500 * 1024 * 1024));
  }
  zip.close();
  return result;
}

/** Uploads a file to the import as the browser does: the bytes as the body, the name as a query parameter */
export function uploadImport(app: Hono<AppEnv>, user: Pick<TestUser, "cookie"> | undefined, name: string, bytes: Uint8Array | string | ReadableStream) {
  const headers: Record<string, string> = { "origin": testOrigin, "content-type": "application/octet-stream" };
  if (user) {
    headers.cookie = user.cookie;
  }
  return app.request(`/api/v1/me/imports?name=${encodeURIComponent(name)}`, { method: "POST", headers, body: typeof bytes === "string" ? Buffer.from(bytes) : bytes });
}

const megabyte = 1024 * 1024;

/** The limits of the server's defaults, or tighter ones for a test */
export function testLimits(overrides: Partial<ImportLimits> = {}): ImportLimits {
  return { documentBytes: 64 * megabyte, pictureBytes: 10 * megabyte, nestedZipBytes: 64 * megabyte, budget: { entries: 50_000, bytes: 2048 * megabyte }, ...overrides };
}

/**
 * Detects and reads `bytes` as an uploaded file called `name` would be: the module that recognizes it (or undefined)
 * and its bundle. Every picture is read too, so the test can check them; the file is closed afterwards.
 */
export async function readImport(name: string, bytes: Uint8Array | string, limits: ImportLimits = testLimits(), modules: ImportFormatModule[] = importFormatModules) {
  const dir = mkdtempSync(join(tmpdir(), "risu-import-"));
  const path = join(dir, "upload");
  writeFileSync(path, bytes);
  const file = await openImportFile(path, name, limits);
  try {
    let found: ImportFormatModule | undefined;
    for (const module of modules) {
      if (await module.detect(file)) {
        found = module;
        break;
      }
    }
    if (!found) {
      return { format: undefined, bundle: undefined, pictures: new Map<string, Uint8Array | null>() };
    }
    const bundle = await found.read(file);
    const pictures = new Map<string, Uint8Array | null>();
    for (const recipe of bundle.recipes) {
      const sources = [...(recipe.cover ? [["cover", recipe.cover] as const] : []), ...Object.entries(recipe.stepPictures)];
      for (const [which, read] of sources) {
        pictures.set(`${recipe.fields.title}/${which}`, await read().catch(() => null));
      }
    }
    for (const collection of bundle.collections) {
      if (collection.cover) {
        pictures.set(`collection ${collection.name}/cover`, await collection.cover().catch(() => null));
      }
    }
    return { format: found.id, bundle, pictures };
  } finally {
    file.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
