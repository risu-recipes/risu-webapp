import { describe, expect, it } from "bun:test";
import { buildCalendar, escapeText, foldLine } from "./ics";

describe("escapeText", () => {
  it("escapes backslashes, semicolons, commas and line breaks", () => {
    expect(escapeText("a,b;c\\d\ne\r\nf")).toBe(String.raw`a\,b\;c\\d\ne\nf`);
  });
});

describe("foldLine", () => {
  const octets = (line: string) => new TextEncoder().encode(line).length;

  it("keeps short lines whole", () => {
    expect(foldLine("SUMMARY:Soup")).toEqual(["SUMMARY:Soup"]);
  });

  it("folds at 75 octets with a leading space on continuations and loses nothing", () => {
    const line = `DESCRIPTION:${"x".repeat(200)}`;
    const lines = foldLine(line);
    expect(lines.every((entry) => octets(entry) <= 75)).toBe(true);
    expect(lines[0]).toHaveLength(75);
    expect(lines.slice(1).every((entry) => entry.startsWith(" "))).toBe(true);
    expect(lines.map((entry, index) => (index ? entry.slice(1) : entry)).join("")).toBe(line);
  });

  it("does not split multi-byte characters", () => {
    const line = `SUMMARY:${"ä".repeat(60)}😀${"ö".repeat(40)}`;
    const lines = foldLine(line);
    expect(lines.every((entry) => octets(entry) <= 75)).toBe(true);
    expect(lines.map((entry, index) => (index ? entry.slice(1) : entry)).join("")).toBe(line);
  });
});

describe("buildCalendar", () => {
  it("writes CRLF lines and all-day events that end on the next day", () => {
    const text = buildCalendar({ name: "Home, sweet", timezone: "Europe/Berlin", productId: "-//Test//EN", events: [{ uid: "e1@x", stamp: new Date("2026-12-01T10:20:30.456Z"), sequence: 3, date: "2026-12-31", summary: "Dinner: Soup" }] });
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(text).toContain("X-WR-CALNAME:Home\\, sweet\r\n");
    expect(text).toContain("DTSTAMP:20261201T102030Z\r\nLAST-MODIFIED:20261201T102030Z\r\nSEQUENCE:3\r\n");
    expect(text).toContain("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n");
    expect(text.replaceAll("\r\n", "")).not.toContain("\n");
  });
});
