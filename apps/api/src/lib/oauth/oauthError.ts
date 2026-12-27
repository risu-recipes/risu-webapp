import type { ContentfulStatusCode } from "hono/utils/http-status";

/** OAuth endpoints answer in the RFC 6749 error format instead of ours */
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
