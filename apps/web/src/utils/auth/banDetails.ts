import { ApiRequestError, isApiRequestError } from "../../api/client";

/** What the server tells a banned person who entered the right password; null fields mean none was set */
export interface BanDetails {
  reason: string | null;
  /** ISO time */
  expiresAt: string | null;
}

/** A sign-in refused because the account is banned, with the reason and end date the admin set */
export class BannedUserError extends ApiRequestError {
  readonly ban: BanDetails;

  constructor(message: string, ban: BanDetails) {
    super(403, "BANNED_USER", message);
    this.ban = ban;
  }
}

export type BanFields = { banReason?: unknown; banExpires?: unknown };

/** Reads the ban fields of the server's refusal (`banReason`, `banExpires`) */
export function banDetailsOf(body: BanFields): BanDetails {
  return {
    reason: typeof body.banReason === "string" && body.banReason ? body.banReason : null,
    expiresAt: typeof body.banExpires === "string" && !Number.isNaN(Date.parse(body.banExpires)) ? body.banExpires : null,
  };
}

/** The ban details a failed sign-in carries; undefined for any other error (or a ban told without details) */
export function banOfError(error: unknown): BanDetails | undefined {
  return isApiRequestError(error) && error instanceof BannedUserError ? error.ban : undefined;
}
