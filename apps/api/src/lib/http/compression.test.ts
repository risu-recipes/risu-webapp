import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "bun:test";
import { acceptsEncoding, compressJson, negotiateJson } from "./compression";

describe("compression", () => {
  it.each([
    [undefined, false],
    ["", false],
    ["gzip", true],
    ["gzip, deflate, br", true],
    ["br;q=1.0, gzip;q=0.5", true],
    ["GZIP", true],
    ["x-gzip", true],
    ["br", false],
    ["gzip;q=0", false],
    ["*", true],
    ["*;q=0", false],
    ["gzip;q=0, *", false],
    ["identity", false],
  ] as const)("takes gzip for %p: %p", (header, expected) => {
    expect(acceptsEncoding(header, "gzip")).toBe(expected);
  });

  it("reads brotli the same way", () => {
    expect([acceptsEncoding("gzip, br", "br"), acceptsEncoding("br;q=0, gzip", "br"), acceptsEncoding("gzip", "br")]).toEqual([true, false, false]);
  });

  it("sends gzip with its headers only when the request takes it", () => {
    const body = compressJson({ foods: Array.from({ length: 50 }, (_, index) => ({ id: `food-${index}`, name: "Onion" })) });
    expect(JSON.parse(gunzipSync(body.gzip).toString())).toEqual(JSON.parse(new TextDecoder().decode(body.json)));
    const zipped = negotiateJson(body, "gzip, br");
    expect(zipped.bytes).toBe(body.gzip);
    expect(zipped.headers).toEqual({ "Content-Type": "application/json; charset=UTF-8", "Vary": "Accept-Encoding", "Content-Encoding": "gzip" });
    const plain = negotiateJson(body, undefined);
    expect(plain.bytes).toBe(body.json);
    expect(plain.headers["Content-Encoding"]).toBeUndefined();
    expect(plain.headers.Vary).toBe("Accept-Encoding");
  });
});
