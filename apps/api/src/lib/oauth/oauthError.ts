import type { ContentfulStatusCode } from "hono/utils/http-status";

/** An error of the OAuth endpoints, which answer in the format of RFC 6749 (`error`, `error_description`) instead of ours */
export class OAuthError extends Error {
  constructor(
    readonly code: string,
    readonly description: string,
    readonly status: ContentfulStatusCode = 400
  ) {
    super(description);
  }

  toJSON() {
    return { error: this.code, error_description: this.description };
  }
}
