import { describe, expect, it } from "bun:test";
import { newPeerKeys } from "./peerKeys";
import { answerHeader, isAnswerOf, maxRequestAgeMs, readSignature, signedHeaders } from "./peerSignature";

const keys = newPeerKeys();
const parts = { method: "POST", origin: "https://mia.example.org", path: "/api/v1/peer/changed?a=1", body: "{\"x\":1}" };
const now = new Date("2026-12-25T12:00:00Z");
const signed = (key = keys) => new Headers(signedHeaders(key, { ...parts, communityId: "c1" }, now));

describe("the signature of a request between servers", () => {
  it("names the server and the community", () => {
    expect(readSignature(signed(), parts, now)).toEqual({ key: keys.publicKey, communityId: "c1" });
  });

  it.each([
    ["method", { method: "GET" }],
    ["origin", { origin: "https://paul.example.org" }],
    ["path", { path: "/api/v1/peer/changed?a=2" }],
    ["body", { body: "{\"x\":2}" }],
  ])("does not hold for another %s", (_name, change) => {
    expect(readSignature(signed(), { ...parts, ...change }, now)).toBeNull();
  });

  it("does not hold for another community or another server's key", () => {
    const otherCommunity = signed();
    otherCommunity.set("risu-community", "c2");
    expect(readSignature(otherCommunity, parts, now)).toBeNull();
    const otherKey = signed();
    otherKey.set("risu-key", newPeerKeys().publicKey);
    expect(readSignature(otherKey, parts, now)).toBeNull();
  });

  it("holds for five minutes, in both directions", () => {
    const after = (ms: number) => readSignature(signed(), parts, new Date(now.getTime() + ms));
    expect(after(maxRequestAgeMs)).not.toBeNull();
    expect(after(-maxRequestAgeMs)).not.toBeNull();
    expect(after(maxRequestAgeMs + 1)).toBeNull();
    expect(after(-maxRequestAgeMs - 1)).toBeNull();
  });

  it("is null, not an error, without headers or with nonsense in them", () => {
    expect(readSignature(new Headers(), parts, now)).toBeNull();
    for (const name of ["risu-key", "risu-time", "risu-signature"]) {
      const headers = signed();
      headers.set(name, "nonsense");
      expect(readSignature(headers, parts, now)).toBeNull();
    }
  });
});

describe("the signature of an answer", () => {
  const request = signedHeaders(newPeerKeys(), { ...parts, communityId: "c1" }, now);
  const answered = (by = keys, to = request) => new Headers([answerHeader(by, new Headers(to))]);

  it("proves that the server with the key gave it to this request", () => {
    expect(isAnswerOf(keys.publicKey, request, answered())).toBe(true);
    expect(isAnswerOf(keys.publicKey, request, answered(newPeerKeys()))).toBe(false);
    expect(isAnswerOf(keys.publicKey, request, answered(keys, signedHeaders(keys, { ...parts, communityId: "c1" }, now)))).toBe(false);
    expect(isAnswerOf(keys.publicKey, request, new Headers())).toBe(false);
  });
});
