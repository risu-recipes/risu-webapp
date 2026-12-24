import { describe, expect, it } from "bun:test";
import { decodeEntities, oneLine, plainText } from "./text";

describe("text", () => {
  it("decodes named, decimal and hex entities and leaves unknown ones", () => {
    expect(decodeEntities("Tom &amp; Jerry &#39;s &#x27;x&#x27; &frac12; &bogus; &#0;")).toBe("Tom & Jerry 's 'x' \u00BD &bogus; &#0;");
  });

  it("strips tags, keeps block breaks as lines and collapses spaces", () => {
    expect(plainText("<p>Mix  well.</p><p>Bake&nbsp;it.<br/>Serve</p>")).toBe("Mix well.\nBake it.\nServe");
    expect(oneLine("<p>A</p><p>B</p>")).toBe("A B");
  });

  it("does not turn encoded tags into tags", () => {
    expect(plainText("a &lt;b&gt; c")).toBe("a <b> c");
  });
});
