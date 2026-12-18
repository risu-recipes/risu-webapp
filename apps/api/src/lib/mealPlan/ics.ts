const encoder = new TextEncoder();

/** RFC 5545 TEXT: backslash, semicolon, comma and line breaks are escaped */
export function escapeText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
}

/** Folds a content line at 75 octets (never inside a multi-byte character); continuation lines start with a space */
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
  /** When the event last changed: stable, so the feed (and its ETag) only changes with the plan */
  stamp: Date;
  /** Counts up with every change, so calendar apps replace their copy */
  sequence: number;
  /** `YYYY-MM-DD`: all-day event */
  date: string;
  summary: string;
  description?: string;
  url?: string;
}

const compact = (date: string) => date.replaceAll("-", "");
const utcStamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");

function nextDay(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

/** A VCALENDAR with one all-day VEVENT per event, CRLF line ends */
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
      `DTEND;VALUE=DATE:${compact(nextDay(event.date))}`,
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
