import { describe, expect, it } from "bun:test";
import { decodeEntities, oneLine, pageText, plainText } from "./text";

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

describe("pageText", () => {
  it("keeps what a person reads, without scripts, styles and menus", () => {
    const html = "<html><head><title>T</title></head><body><nav>Home</nav><SCRIPT>if (a < b) {}</SCRIPT ><style>p{}</style><h1>Soup &amp; bread</h1><p>Boil<br>water</p></body>";
    expect(pageText(html, 100)).toBe("Soup & bread\nBoil\nwater");
    expect(pageText(html, 4)).toBe("Soup");
  });

  it("stops at an element that never ends, and stays fast on many of them", () => {
    expect(pageText("<p>Soup</p><script>never closed <p>gone</p>", 100)).toBe("Soup");
    const started = performance.now();
    pageText("<script>".repeat(200_000), 100);
    pageText("<svg></svg>".repeat(200_000), 100);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
