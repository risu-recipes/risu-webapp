/** The consent page of a connection request */
export const connectPath = (requestId: string) => `/connect?request=${encodeURIComponent(requestId)}`;

/** The request id when a return address is the consent page, so the login can say which app waits */
export function connectRequestIdOf(returnTo: string | null | undefined): string | null {
  if (!returnTo?.startsWith("/connect?")) return null;
  return new URLSearchParams(returnTo.slice("/connect".length)).get("request");
}
