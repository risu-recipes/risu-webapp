const weekMs = 7 * 24 * 60 * 60 * 1000;

/** The API takes one request per recipe per week, so a recent one means the viewer already asked */
export function askedRecently(requestedAt: string | null, now = Date.now()): boolean {
  return requestedAt !== null && now - new Date(requestedAt).getTime() < weekMs;
}
