/** The address in full; null for anything but http(s), because people click on these */
export function webAddress(link: string | undefined, base?: string): string | null {
  const url = link ? URL.parse(link, base) : null;
  return url && (url.protocol === "https:" || url.protocol === "http:") ? url.href : null;
}
