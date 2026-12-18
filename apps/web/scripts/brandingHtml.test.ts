import { branding } from "@risu/shared/branding";
import { describe, expect, it } from "vitest";
import { withBranding } from "./brandingHtml";

describe("withBranding", () => {
  it("replaces the name and description placeholders", () => {
    const html = "<title>%APP_NAME%</title><meta content=\"%APP_DESCRIPTION%\" />";
    expect(withBranding(html)).toBe(`<title>${branding.name}</title><meta content="${branding.description}" />`);
  });

  it("leaves other text alone", () => {
    expect(withBranding("<p>hi</p>")).toBe("<p>hi</p>");
  });
});
