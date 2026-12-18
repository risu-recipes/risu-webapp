/** The time zone of this browser, e.g. "Europe/Berlin"; UTC when it cannot tell */
export function browserTimeZone(): string {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** Every time zone the browser knows plus UTC, with `current` included even if the browser lists it under another name */
export function timeZoneOptions(current?: string): string[] {
  const known = Intl.supportedValuesOf("timeZone");
  // Engines list only the canonical zones and leave out "UTC", which browserTimeZone answers on a UTC machine
  const zones = known.includes("UTC") ? known : [...known, "UTC"];
  return current && !zones.includes(current) ? [current, ...zones] : zones;
}
