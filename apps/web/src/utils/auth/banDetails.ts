import { ApiRequestError, isApiRequestError } from "@/api/client";

/** Told after a correct password; null fields mean none was set */
export interface BanDetails {
  reason: string | null;
  /** ISO time */
  expiresAt: string | null;
}

export class BannedUserError extends ApiRequestError {
  readonly ban: BanDetails;

  constructor(message: string, ban: BanDetails) {
    super(403, "BANNED_USER", message);
    this.ban = ban;
  }
}

export type BanFields = { banReason?: unknown; banExpires?: unknown };

export function banDetailsOf(body: BanFields): BanDetails {
  return {
    reason: typeof body.banReason === "string" && body.banReason ? body.banReason : null,
    expiresAt: typeof body.banExpires === "string" && !Number.isNaN(Date.parse(body.banExpires)) ? body.banExpires : null,
  };
}

export function banOfError(error: unknown): BanDetails | undefined {
  return isApiRequestError(error) && error instanceof BannedUserError ? error.ban : undefined;
}
