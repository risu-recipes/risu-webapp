import { branding } from "@risu/shared/branding";
import deCommon from "./de/common";
import deSharing from "./de/sharing";
import enCommon from "./en/common";
import enSharing from "./en/sharing";

describe("appName", () => {
  it("comes from the branding in every language, so a rename is one change", () => {
    expect(enCommon.appName).toBe(branding.name);
    expect(deCommon.appName).toBe(branding.name);
  });

  it("names the app on the page of a share link that is gone", () => {
    expect(enSharing.gone.open).toBe(`Open ${branding.name}`);
    expect(deSharing.gone.open).toBe(`${branding.name} öffnen`);
  });
});
