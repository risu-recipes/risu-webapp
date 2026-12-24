import type { Language } from "../../i18n/languages";
import { cityNames, regionNames } from "./placeNames";

export interface TimeZoneOption {
  id: string;
  /** "New York (GMT-5)"; no two options share one */
  label: string;
  /** Minutes ahead of GMT */
  offset: number;
  /** The words it is found by, folded: city, region and the id */
  words: string[];
}

/** The time zone of this browser, e.g. "Europe/Berlin"; UTC when it cannot tell */
export function browserTimeZone(): string {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** Minutes the zone is ahead of GMT at the given time; null for a zone this browser does not know */
export function offsetOf(timeZone: string, at: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" }).formatToParts(at);
    const match = /([+\-−])(\d{1,2})(?::(\d{2}))?/.exec(parts.find((part) => part.type === "timeZoneName")?.value ?? "");
    if (!match) return 0;
    const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
    return match[1] === "+" ? minutes : 0 - minutes;
  } catch {
    return null;
  }
}

/** "GMT+1", "GMT-3:30", and "GMT" without a difference */
export function gmtText(offset: number): string {
  if (offset === 0) return "GMT";
  const minutes = Math.abs(offset) % 60;
  return `GMT${offset > 0 ? "+" : "-"}${Math.floor(Math.abs(offset) / 60)}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}`;
}

const isUtc = (id: string) => /^(?:Etc\/)?(?:UTC|UCT|GMT|GMT[+-]?0|Greenwich|Universal|Zulu)$/.test(id);
const isPlainOffset = (id: string) => /^Etc\/GMT[+-]\d+$/.test(id);
const regionOf = (id: string) => (id.includes("/") ? id.split("/")[0] : "");
const readable = (part: string) => part.replaceAll("_", " ");

/** "New York", or with its state "Knox, Indiana" where the id has one */
function cityOf(id: string, language: Language): string {
  const known = cityNames[id]?.[language];
  if (known) return known;
  const [city, ...area] = id.split("/").slice(1).reverse();
  return [city ?? id, ...area].map(readable).join(", ");
}

const cityKey = (id: string, language: Language = "en") => `${regionOf(id)}|${cityOf(id, language)}`;

/** The ids a renamed city goes by, so its old name still finds it: "Kiev" the zone "Europe/Kyiv" */
const idsByCity = new Map<string, string[]>();
for (const id of Object.keys(cityNames)) idsByCity.set(cityKey(id), [...(idsByCity.get(cityKey(id)) ?? []), id]);

const withOffset = (name: string, offset: number | null) => (offset === null ? name : `${name} (${gmtText(offset)})`);

function labelOf(id: string, name: string, offset: number | null): string {
  if (isUtc(id)) return "UTC";
  // The sign in these ids is turned around ("Etc/GMT+5" is GMT-5), so only the real difference is shown
  return isPlainOffset(id) && offset !== null ? gmtText(offset) : withOffset(name, offset);
}

/** A time zone as it is shown: its city and the difference to GMT on that day, "Berlin (GMT+1)", and "UTC" */
export function timeZoneLabel(id: string, language: Language, at = new Date()): string {
  return labelOf(id, cityOf(id, language), offsetOf(id, at));
}

/** Lower case without accents, so "zurich" finds "Zürich" */
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const wordsOf = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * Every time zone the browser knows plus UTC, by difference to GMT and then by name. `current` is always among them
 * under its own id, in place of an older or newer id for the same city. Cities of the same name get their region.
 */
export function timeZoneOptions(current: string | undefined, language: Language, at = new Date()): TimeZoneOption[] {
  // Engines list only the canonical zones and leave out "UTC", which browserTimeZone answers on a UTC machine
  const ids = new Set([...(current ? [current] : []), ...Intl.supportedValuesOf("timeZone"), "UTC"]);
  const zones = new Map<string, { id: string; name: string; region: string; offset: number | null }>();
  for (const id of ids) {
    const zone = { id, name: isUtc(id) ? "UTC" : cityOf(id, language), region: isUtc(id) ? "" : regionOf(id), offset: offsetOf(id, at) };
    const key = isPlainOffset(id) ? id : `${zone.region}|${zone.name}|${zone.offset}`;
    if (!zones.has(key)) zones.set(key, zone);
  }
  const counts = new Map<string, number>();
  for (const { name } of zones.values()) counts.set(name, (counts.get(name) ?? 0) + 1);

  const labels = new Set<string>();
  return [...zones.values()]
    .map(({ id, name, region, offset }) => {
      const regionName = regionNames[region]?.[language] ?? region;
      const label = labelOf(id, counts.get(name)! > 1 && regionName ? `${name}, ${regionName}` : name, offset);
      const unique = labels.has(label) ? `${label}, ${id}` : label;
      labels.add(unique);
      return { id, label: unique, offset: offset ?? 0, words: wordsOf([name, regionName, id, ...(idsByCity.get(cityKey(id)) ?? [])].join(" ")) };
    })
    .sort((a, b) => a.offset - b.offset || a.label.localeCompare(b.label, language));
}

/** "GMT+5", "utc+5:30" or "+5" as "+5" and "+5:30"; undefined for anything else */
const typedOffset = (word: string) => /^(?:gmt|utc)?([+\-−]\d{1,2}(?::\d{0,2})?)$/.exec(word)?.[1].replace("−", "-").replace(/^([+-])0(?=\d)/, "$1");

/** Whether the typed text finds the zone: every word starts one of its words, or is its difference to GMT ("berlin", "new york", "GMT+1") */
export function matchesTimeZone({ words, offset }: TimeZoneOption, typed: string): boolean {
  const gmt = offset === 0 ? "+0" : gmtText(offset).slice(3);
  return fold(typed)
    .replace(/(gmt|utc)\s+(?=[+\-−])/g, "$1")
    .split(/[\s,()/_]+/)
    .filter(Boolean)
    .every((word) => {
      const difference = typedOffset(word);
      if (difference) return gmt === difference || gmt.startsWith(difference.includes(":") ? difference : `${difference}:`);
      return wordsOf(word).every((part) => part === "gmt" || words.some((known) => known.startsWith(part)));
    });
}
