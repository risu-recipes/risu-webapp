import type { z } from "zod";
import type { AppContext, DbCtx } from "../../context";
import type { PinnedGetRequest } from "../http/outbound/pinnedFetch";
import type { Lookup } from "../http/outbound/targets";
import type { PeerError } from "./peerError";
import { Buffer } from "node:buffer";
import { branding } from "@risu/shared/branding";
import { isApiError } from "@risu/shared/errors";
import { peerAnswerSchema, peerProtocol } from "@risu/shared/peer";
import { cappedChunks, readCapped } from "../http/cappedBody";
import { createPinnedGet } from "../http/outbound/pinnedFetch";
import { checkTarget, resolveHost } from "../http/outbound/targets";
import { isPassedOn, peerError } from "./peerError";
import { ownPeerKeys } from "./peerKeysStore";
import { isAnswerOf, signedHeaders } from "./peerSignature";

/** The longest answers: 200 list entries with long descriptions, or an overview of 10,000 recipes */
const maxAnswerBytes = 16 * 1024 * 1024;
/** Covers and step pictures are at most 800 pixels wide */
const maxPictureBytes = 4 * 1024 * 1024;
const pictureTypes = new Set(["image/webp", "image/jpeg", "image/png", "image/avif"]);

export interface PeerRequest {
  /** Below `/api/v1/peer` */
  path: string;
  method?: "GET" | "POST";
  body?: unknown;
  /** Half the time limit: somebody waits for this server's answer meanwhile, with the same limit */
  quick?: boolean;
}

/** A server in a community both are in: the request is signed for it, and only an answer signed with this key counts */
export interface PeerTarget {
  key: string;
  origin: string;
  communityId: string;
}

export interface TransportDeps {
  /** Replaces the real transport (createPinnedGet) in tests */
  fetch?: (url: string, init: PinnedGetRequest) => Promise<Response>;
  lookup?: Lookup;
}

/** Read as fast as the browser takes it; when that goes away, reading stops */
function streamOf(chunks: AsyncGenerator<Uint8Array>): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await chunks.next();
      if (done) {
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
    async cancel() {
      await chunks.return(undefined);
    },
  });
}

type TransportCtx = DbCtx & Pick<AppContext, "config">;

/** How this server talks to others: signed, only to addresses it may call, with a time limit, and never reading more than it expects */
export function createPeerTransport(ctx: TransportCtx, deps: TransportDeps = {}) {
  const { allow_insecure_targets: insecure, timeout_seconds: timeout } = ctx.config.communities;
  const policy = { allowPrivate: insecure, allowPublicHttp: insecure };
  const lookup = deps.lookup ?? resolveHost;
  const closing = new AbortController();
  const fetch = deps.fetch ?? createPinnedGet(policy, lookup);

  async function send(to: PeerTarget | string, request: PeerRequest): Promise<Response> {
    const target = typeof to === "string" ? null : to;
    const origin = typeof to === "string" ? to : to.origin;
    const path = `/api/v1/peer${request.path}`;
    const method = request.method ?? "GET";
    const body = request.body === undefined ? "" : JSON.stringify(request.body);
    const signature = target ? signedHeaders(ownPeerKeys(ctx), { method, origin, path, communityId: target.communityId, body }) : {};
    let response: Response;
    try {
      await checkTarget(origin, policy, lookup);
      response = await fetch(`${origin}${path}`, {
        method,
        ...(body ? { body } : {}),
        // Without a length node:http sends the body in chunks, which some proxies refuse
        headers: { "user-agent": `${branding.dockerImage}-communities`, ...(body ? { "content-type": "application/json", "content-length": String(Buffer.byteLength(body)) } : {}), ...signature },
        signal: AbortSignal.any([AbortSignal.timeout(timeout * (request.quick ? 500 : 1000)), closing.signal]),
      });
    } catch {
      throw peerError("server_unreachable");
    }
    if (target && !isAnswerOf(target.key, signature, response.headers)) {
      await response.body?.cancel().catch(() => {});
      throw peerError("server_unreachable");
    }
    return response;
  }

  /** What the other server said; an answer that is none of ours (a proxy's error page) counts as no answer */
  async function read(response: Response): Promise<unknown> {
    try {
      return JSON.parse(new TextDecoder().decode(await readCapped(response, maxAnswerBytes, () => peerError("server_unreachable"))));
    } catch {
      throw peerError("server_unreachable");
    }
  }

  async function refusal(response: Response): Promise<PeerError> {
    const answer = await read(response).catch(() => null);
    return peerError(isApiError(answer) && isPassedOn(answer.error) ? answer.error : "server_unreachable");
  }

  return {
    /** Cuts off every request; new ones fail at once */
    close: () => closing.abort(),

    /** Asks another server and reads its answer. Only an address (a string) is asked without a signature, and may be anybody. Throws a PeerError */
    async ask<T extends z.ZodType>(to: PeerTarget | string, request: PeerRequest, schema: T): Promise<z.output<T>> {
      const response = await send(to, request);
      if (!response.ok) {
        throw await refusal(response);
      }
      const answer = await read(response);
      const version = peerAnswerSchema.safeParse(answer);
      if (!version.success) {
        throw peerError("server_unreachable");
      }
      const result = version.data.protocol === peerProtocol ? schema.safeParse(answer) : undefined;
      if (!result?.success) {
        throw peerError("server_needs_update");
      }
      return result.data;
    },

    /** A picture as a stream, to pass it on without keeping it */
    async picture(to: PeerTarget, request: PeerRequest): Promise<{ contentType: string; body: ReadableStream<Uint8Array> }> {
      const response = await send(to, request);
      if (!response.ok) {
        throw await refusal(response);
      }
      const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
      if (!pictureTypes.has(contentType)) {
        await response.body?.cancel();
        throw peerError("not_found");
      }
      return { contentType, body: streamOf(cappedChunks(response, maxPictureBytes, () => peerError("server_unreachable"))) };
    },
  };
}

export type PeerTransport = ReturnType<typeof createPeerTransport>;
