import type { ErrorCode } from "@risu/shared/errors";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { CodedHttpException } from "../http/errors";

/** What went wrong with another server. An HTTP error of ours at the same time, so a route that asks one needs no translation */
export class PeerError extends CodedHttpException {}

const statusOf: Partial<Record<ErrorCode, ContentfulStatusCode>> = {
  not_found: 404,
  rate_limited: 429,
  server_unreachable: 502,
  server_needs_update: 502,
};

const messages: Partial<Record<ErrorCode, string>> = {
  not_found: "The other server does not have this",
  rate_limited: "The other server got too many requests, try again later",
  server_unreachable: "The other server does not answer",
  server_needs_update: "The two servers run versions that do not understand each other",
  community_unknown: "The other server is not in this community",
  community_invite_invalid: "This invite was used or has expired",
  community_full: "The community has as many servers as it can have",
  address_not_reachable: "The community's admin server could not reach this server at its address",
};

export function peerError(code: ErrorCode): PeerError {
  return new PeerError(statusOf[code] ?? 409, code, messages[code] ?? "The other server refused this");
}

/** The answers of another server a person can do something about; anything else it says is its own trouble */
export const isPassedOn = (code: ErrorCode): boolean => messages[code] !== undefined;
