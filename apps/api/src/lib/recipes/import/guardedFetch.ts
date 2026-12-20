import type { Lookup, TargetPolicy } from "../../http/outbound/targets";
import { checkTarget, TargetError } from "../../http/outbound/targets";
import { RecipeImportError } from "./importError";

/** The transport: one GET, no redirects followed (see createPinnedGet) */
export type FetchOnce = (url: string, init: { headers: Record<string, string>; signal?: AbortSignal }) => Promise<Response>;

export interface FetchLimits {
  timeoutMs: number;
  maxPageBytes: number;
  maxImageBytes: number;
  maxRedirects: number;
}

export const defaultLimits: FetchLimits = { timeoutMs: 10_000, maxPageBytes: 3 * 1024 * 1024, maxImageBytes: 10 * 1024 * 1024, maxRedirects: 4 };

export interface FetchedBody {
  /** The address after redirects */
  url: string;
  contentType: string;
  /** The whole `Content-Type` header, for its charset */
  contentTypeHeader: string;
  bytes: Uint8Array;
}

interface Options {
  accept: string;
  /** Lower-case content types (without parameters) that may be read */
  allowType: (contentType: string) => boolean;
  maxBytes: number;
}

function asImportError(error: unknown): RecipeImportError {
  if (error instanceof RecipeImportError) {
    return error;
  }
  if (error instanceof TargetError) {
    return error.code === "blocked_target" ? new RecipeImportError("blocked_target", "This address is not allowed") : error.code === "unresolvable" ? new RecipeImportError("site_not_found", "The website could not be found: its host name does not resolve") : new RecipeImportError("invalid_url", "This is not a web address");
  }
  return new RecipeImportError("unreachable", "The page could not be reached");
}

/** Statuses with which a site turns away requests that do not come from a browser it trusts */
const refusingStatuses = new Set([401, 403, 429, 451]);

/** A RecipeImportError for an answer that is neither a success nor a redirect */
function statusError(response: Response): RecipeImportError {
  const { status } = response;
  // Bot protection (Cloudflare and the like) answers with a challenge page instead of the content
  if (refusingStatuses.has(status) || (status === 503 && response.headers.has("cf-mitigated"))) {
    return new RecipeImportError("site_refused", `The site refuses automated requests (status ${status})`);
  }
  if (status === 404 || status === 410) {
    return new RecipeImportError("page_not_found", `The site has no page at this address (status ${status})`);
  }
  if (status >= 500) {
    return new RecipeImportError("site_error", `The site has a problem (status ${status})`);
  }
  return new RecipeImportError("unreachable", `The page answered with status ${status}`);
}

async function readLimited(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length"));
  if (declared > maxBytes) {
    void response.body?.cancel();
    throw new RecipeImportError("page_too_large", "The page is too large to read");
  }
  const reader = response.body?.getReader();
  if (!reader) {
    return new Uint8Array();
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.byteLength;
    if (size > maxBytes) {
      // Stop reading: what is left is never downloaded
      void reader.cancel();
      throw new RecipeImportError("page_too_large", "The page is too large to read");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * Gets a document from a link that has not been trusted: the address is checked before every hop (also after each
 * redirect), the transport checks the addresses it really connects to, and time, size and content type are limited.
 * Every failure is a RecipeImportError.
 */
export async function guardedGet(
  start: string,
  deps: { fetchOnce: FetchOnce; lookup: Lookup; policy: TargetPolicy; limits: FetchLimits; userAgent: string },
  options: Options
): Promise<FetchedBody> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      abort.abort();
      reject(new RecipeImportError("site_timeout", "The site took too long to answer"));
    }, deps.limits.timeoutMs);
  });
  const run = async (): Promise<FetchedBody> => {
    let url = start;
    for (let hop = 0; ; hop++) {
      await checkTarget(url, deps.policy, deps.lookup);
      const response = await deps.fetchOnce(url, { headers: { "user-agent": deps.userAgent, "accept": options.accept }, signal: abort.signal });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        void response.body?.cancel();
        if (hop >= deps.limits.maxRedirects) {
          throw new RecipeImportError("unreachable", "Too many redirects");
        }
        try {
          url = new URL(location, url).href;
        } catch {
          throw new RecipeImportError("unreachable", "The page redirects to an invalid address");
        }
        continue;
      }
      if (response.status < 200 || response.status >= 300) {
        void response.body?.cancel();
        throw statusError(response);
      }
      const contentTypeHeader = response.headers.get("content-type") ?? "";
      const contentType = contentTypeHeader.split(";")[0]!.trim().toLowerCase();
      if (!options.allowType(contentType)) {
        void response.body?.cancel();
        throw new RecipeImportError("not_a_web_page", "The address does not serve the expected kind of content");
      }
      return { url, contentType, contentTypeHeader, bytes: await readLimited(response, options.maxBytes) };
    }
  };
  try {
    return await Promise.race([run(), timeout]);
  } catch (error) {
    throw asImportError(error);
  } finally {
    clearTimeout(timer);
    // Whatever is still open (a body we stopped reading, a hung connection) ends here
    abort.abort();
  }
}
