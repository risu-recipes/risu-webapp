/** Host only; the whole address for http, as that is unusual */
export function hostOf(origin: string): string {
  return origin.replace(/^https:\/\//, "");
}
