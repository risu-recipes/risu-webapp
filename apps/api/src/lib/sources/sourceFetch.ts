import type { AppContext } from "../../context";
import type { PinnedGetRequest } from "../http/outbound/pinnedFetch";
import type { Lookup } from "../http/outbound/targets";
import { branding } from "@risu/shared/branding";
import { cappedStream, readCapped } from "../http/cappedBody";
import { createPinnedGet } from "../http/outbound/pinnedFetch";
import { checkTarget, resolveHost } from "../http/outbound/targets";
import { SourceError } from "./sourceError";

const maxPageBytes = 32 * 1024 * 1024;
const maxPictureBytes = 4 * 1024 * 1024;
const maxRedirects = 3;
/** No svg: it can hold scripts */
const pictureTypes = new Set(["image/webp", "image/jpeg", "image/png", "image/avif"]);

export interface SourceFetchDeps {
  /** For tests */
  fetch?: (url: string, init: PinnedGetRequest) => Promise<Response>;
  lookup?: Lookup;
}

const unreachable = () => new SourceError("source_unreachable");

/** Only allowed addresses, also after a redirect; time and size limits */
export function createSourceFetch({ config }: Pick<AppContext, "config">, deps: SourceFetchDeps = {}) {
  const { allow_insecure_targets: insecure, timeout_seconds: timeout } = config.sources;
  const policy = { allowPrivate: insecure, allowPublicHttp: insecure };
  const lookup = deps.lookup ?? resolveHost;
  const fetch = deps.fetch ?? createPinnedGet(policy, lookup);
  const closing = new AbortController();

  /** The key goes to the origin it was entered for only */
  async function get(start: string, { apiKey, until }: { apiKey?: string; until?: AbortSignal } = {}): Promise<Response> {
    const signal = AbortSignal.any([AbortSignal.timeout(timeout * 1000), closing.signal, ...(until ? [until] : [])]);
    let url = start;
    try {
      for (let hop = 0; hop <= maxRedirects; hop++) {
        await checkTarget(url, policy, lookup);
        const authorization = apiKey && new URL(url).origin === new URL(start).origin ? `Bearer ${apiKey}` : undefined;
        const response = await fetch(url, { headers: { "user-agent": `${branding.dockerImage}-sources`, ...(authorization && { authorization }) }, signal });
        const location = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
        if (!location) return response;
        void response.body?.cancel().catch(() => {});
        url = new URL(location, url).href;
      }
    } catch {
      throw unreachable();
    }
    throw unreachable();
  }

  return {
    close: () => closing.abort(),

    /** Undefined when there is nothing at the address; `until` ends it early. Throws SourceError */
    async json(url: string, apiKey?: string, until?: AbortSignal): Promise<unknown> {
      const response = await get(url, { apiKey, until });
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        if (response.status === 401 || response.status === 403) throw new SourceError("source_key_refused");
        if (response.status === 404) return undefined;
        throw unreachable();
      }
      let body: Uint8Array;
      try {
        body = await readCapped(response, maxPageBytes, () => new SourceError("source_unreadable"));
      } catch (error) {
        throw error instanceof SourceError ? error : unreachable();
      }
      try {
        return JSON.parse(new TextDecoder().decode(body));
      } catch {
        throw new SourceError("source_unreadable");
      }
    },

    /** Null when there is no picture this server passes on */
    async picture(url: string): Promise<{ contentType: string; body: ReadableStream<Uint8Array> } | null> {
      const response = await get(url);
      const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
      if (!response.ok || !pictureTypes.has(contentType)) {
        void response.body?.cancel().catch(() => {});
        return null;
      }
      return { contentType, body: cappedStream(response, maxPictureBytes, unreachable) };
    },
  };
}

export type SourceFetch = ReturnType<typeof createSourceFetch>;
