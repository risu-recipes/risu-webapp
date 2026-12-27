import { addDays } from "@risu/shared/calendarDate";

const encoder = new TextEncoder();

/** RFC 5545 TEXT: backslash, semicolon, comma and line breaks are escaped */
export function escapeText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
}

/** Folds at 75 octets without splitting characters; continuations start with a space */
export function foldLine(line: string): string[] {
  const lines: string[] = [];
  let current = "";
  let size = 0;
  let limit = 75;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > limit) {
      lines.push(current);
      current = " ";
      size = 1;
      limit = 75;
    }
    current += char;
    size += bytes;
  }
  lines.push(current);
  return lines;
}

export interface IcsEvent {
  uid: string;
  /** Stable, so the feed and ETag change only with the plan */
  stamp: Date;
  /** Must rise with each change so calendars replace their copy */
  sequence: number;
  /** `YYYY-MM-DD`: all-day event */
  date: string;
  summary: string;
  description?: string;
  url?: string;
}

const compact = (date: string) => date.replaceAll("-", "");
const utcStamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");

/** All-day events, CRLF line ends */
export function buildCalendar(options: { name: string; timezone: string; productId: string; events: IcsEvent[] }): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:${options.productId}`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${escapeText(options.name)}`, `X-WR-TIMEZONE:${options.timezone}`];
  for (const event of options.events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.uid}`,
      `DTSTAMP:${utcStamp(event.stamp)}`,
      `LAST-MODIFIED:${utcStamp(event.stamp)}`,
      `SEQUENCE:${event.sequence}`,
      `DTSTART;VALUE=DATE:${compact(event.date)}`,
      `DTEND;VALUE=DATE:${compact(addDays(event.date, 1))}`,
      `SUMMARY:${escapeText(event.summary)}`,
      ...(event.description ? [`DESCRIPTION:${escapeText(event.description)}`] : []),
      ...(event.url ? [`URL:${event.url}`] : []),
      "TRANSP:TRANSPARENT",
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.flatMap(foldLine).join("\r\n")}\r\n`;
}
