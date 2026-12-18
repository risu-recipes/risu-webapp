import type { SessionInfo } from "../../api/auth";

export type Device = {
  browser: string | null;
  os: string | null;
};

const BROWSERS: [RegExp, string][] = [
  [/Edg(?:e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

// iPhone user agents also say "like Mac OS X", so the phones come first
const SYSTEMS: [RegExp, string][] = [
  [/Android/, "Android"],
  [/iPhone|iPad|iPod/, "iOS"],
  [/Windows/, "Windows"],
  [/CrOS/, "ChromeOS"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Linux|X11/, "Linux"],
];

const firstMatch = (table: [RegExp, string][], text: string) => table.find(([pattern]) => pattern.test(text))?.[1] ?? null;

/** Browser and system named in a user agent, as far as they are recognised */
export function describeUserAgent(userAgent: string | null): Device {
  if (!userAgent) return { browser: null, os: null };
  return { browser: firstMatch(BROWSERS, userAgent), os: firstMatch(SYSTEMS, userAgent) };
}

type DeviceKey = "sessions.deviceBoth" | "sessions.deviceBrowser" | "sessions.deviceOs" | "sessions.deviceUnknown";

/** The text key (in `settings`) and its values for "Firefox on Linux" and its shorter forms */
export function deviceText({ browser, os }: Device): { key: DeviceKey; values: Device } {
  if (browser && os) return { key: "sessions.deviceBoth", values: { browser, os } };
  if (browser) return { key: "sessions.deviceBrowser", values: { browser, os } };
  if (os) return { key: "sessions.deviceOs", values: { browser, os } };
  return { key: "sessions.deviceUnknown", values: { browser, os } };
}

export interface SessionView {
  id: string;
  token: string;
  device: Device;
  updatedAt: Date;
  isCurrent: boolean;
}

/** The session of this browser first, then the others, most recently used first */
export function sessionViews(sessions: SessionInfo[], currentId: string | null): SessionView[] {
  return sessions
    .map((session) => ({
      id: session.id,
      token: session.token,
      device: describeUserAgent(session.userAgent),
      updatedAt: new Date(session.updatedAt),
      isCurrent: session.id === currentId,
    }))
    .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.updatedAt.getTime() - a.updatedAt.getTime());
}

const JUST_NOW_MS = 60_000;

export const isActiveNow = (updatedAt: Date, now: Date): boolean => now.getTime() - updatedAt.getTime() < JUST_NOW_MS;
