import { afterEach, describe, expect, it } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { i18n } from "../../../i18n/i18n";
import { photoFailureMessage } from "./photoFailure";

afterEach(async () => {
  await i18n.changeLanguage("en");
});

describe("photoFailureMessage", () => {
  it("says when photos can be uploaded again after too many", () => {
    expect(photoFailureMessage(new ApiRequestError(429, "rate_limited", "x", undefined, 280))).toBe("The recipe was saved, but you uploaded a lot of photos, so not all of them could be added. Try again in 5 minutes.");
  });

  it("says it in German too", async () => {
    await i18n.changeLanguage("de");
    expect(photoFailureMessage(new ApiRequestError(429, "rate_limited", "x", undefined, 280))).toBe("Das Rezept wurde gespeichert, aber du hast viele Fotos hochgeladen, deshalb konnten nicht alle hinzugefügt werden. Versuch es in 5 Minuten noch einmal.");
  });

  it("keeps the general message for other failures", () => {
    expect(photoFailureMessage(new ApiRequestError(413, "image_too_large", "x"))).toBe("The recipe was saved, but its photo could not be uploaded.");
  });
});
