import { branding } from "./branding";

describe("branding", () => {
  it("has a name and a shorter name for tight spaces", () => {
    expect(branding.name).not.toBe("");
    expect(branding.shortName.length).toBeLessThanOrEqual(branding.name.length);
  });

  it("uses an upper-case config prefix that ends with an underscore", () => {
    expect(branding.envPrefix).toMatch(/^[A-Z]+_$/);
  });

  it("uses a valid Docker image name", () => {
    expect(branding.dockerImage).toMatch(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/);
  });
});
