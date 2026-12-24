import { describe, expect, it } from "bun:test";
import { appOrigin, appUrl } from "./appUrl";

const config = (publicUrl: string) => ({ server: { public_url: publicUrl } });

describe("appUrl", () => {
  it("does not double the slash of a public url that ends with one", () => {
    expect(appUrl(config("https://recipes.example.com/"), "/register?invite=abc")).toBe("https://recipes.example.com/register?invite=abc");
    expect(appUrl(config("https://recipes.example.com"), "/s/abc")).toBe("https://recipes.example.com/s/abc");
  });

  it("keeps the port", () => {
    expect(appOrigin(config("http://192.168.1.10:3000/"))).toBe("http://192.168.1.10:3000");
  });
});
