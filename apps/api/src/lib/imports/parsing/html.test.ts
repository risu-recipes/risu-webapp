import { describe, expect, it } from "bun:test";
import { metaContentOf, pageLanguageOf, scriptsOf, withoutTags } from "./html";

describe("html", () => {
  it("lists scripts with their attributes, whatever their case and spacing", () => {
    expect(scriptsOf("<SCRIPT type='a'>1 < 2</script ><scripts>no</scripts><script>x</script>")).toEqual([
      { attributes: " type='a'", body: "1 < 2" },
      { attributes: "", body: "x" },
    ]);
    expect(scriptsOf("<script>never closed")).toEqual([]);
  });

  it("finds a meta tag by property or name, with either kind of quote", () => {
    const page = "<metadata name=\"a\" content=\"0\"><meta name='a' content='1'><meta content=\"it's\" property=\"og:B\">";
    expect(metaContentOf(page, "a")).toBe("1");
    expect(metaContentOf(page, "og:b")).toBe("it's");
    expect(metaContentOf(page, "c")).toBeUndefined();
  });

  it("reads the language of the page", () => {
    expect(pageLanguageOf("<!doctype html><html class=\"x\" lang=\"de-AT\">")).toBe("de-AT");
    expect(pageLanguageOf("<html><p lang=\"fr\">")).toBeUndefined();
  });

  it("removes tags and keeps a < that is never closed", () => {
    expect(withoutTags("a <b class='x'>b</b> c < d")).toBe("a b c < d");
  });
});
