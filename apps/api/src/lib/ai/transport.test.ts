import type { FakeAi } from "../../test/fakeAi";
import type { AiConnection, AiPart } from "./providers/provider";
import type { AiTransportDeps } from "./transport";
import { beforeEach, describe, expect, it } from "bun:test";
import { z } from "zod";
import { createFakeAi } from "../../test/fakeAi";
import { createMemoryLogger } from "../../test/memoryLogger";
import { waitFor } from "../../test/timing";
import { createAiService } from "./service";

const openAi: AiConnection = { provider: "openai", apiKey: "sk-secret", address: null };
const custom: AiConnection = { provider: "custom", apiKey: null, address: "http://ann:pass-word@ollama.lan:11434/v1" };
const wish = "A cake for my birthday on Sunday";
const photo: AiPart = { type: "image", mimeType: "image/jpeg", data: "cGhvdG8=" };

let ai: FakeAi;
let log: ReturnType<typeof createMemoryLogger>;

beforeEach(() => {
  ai = createFakeAi();
  log = createMemoryLogger();
});

const ask = (connection: AiConnection, { signal, ...deps }: AiTransportDeps & { signal?: AbortSignal } = {}) =>
  createAiService({ log }, { ...ai.deps, ...deps }).ask(connection, "m1", { system: "Help.", messages: [{ role: "user", parts: [photo, { type: "text", text: wish }] }] }, z.object({ color: z.string() }), signal);
const willRefuse = (status: number, message = "No") => ai.willRespond(() => Response.json({ error: { message } }, { status }));
const facts = { model: "m1", files: 1, kilobytes: expect.any(Number), seconds: expect.any(Number) };

describe("AI requests", () => {
  it("logs facts about an answer, but nothing of its content", async () => {
    expect(await ask(openAi)).toEqual({ color: "blue" });
    expect(log.records.map(({ message, fields }) => [message, fields])).toEqual([["The AI provider answered", { provider: "openai", ...facts, tries: 1 }]]);
  });

  it("logs the same facts when there is no connection, without the login of an address", async () => {
    willRefuse(503);
    ai.willRespond(() => Promise.reject(new Error("socket closed")));
    await expect(ask(custom)).rejects.toMatchObject({ aiCode: "ai_unreachable" });
    await expect(ask(custom, { lookup: async () => [] })).rejects.toMatchObject({ aiCode: "ai_unreachable" });
    expect(log.records.map(({ fields }) => fields)).toEqual([
      { provider: "custom", ...facts, tries: 2, reason: "socket closed" },
      { provider: "custom", ...facts, tries: 1, reason: "The host name could not be resolved" },
    ]);
    expect(JSON.stringify(log.records)).not.toContain("pass-word");
  });

  it("logs why a request was refused, but not when that repeats what was asked", async () => {
    willRefuse(400, "Unknown model");
    await expect(ask(openAi)).rejects.toMatchObject({ aiCode: "ai_model_refused" });
    expect(log.records.at(-1)!.fields).toMatchObject({ status: 400, message: "Unknown model" });
    willRefuse(400, `Invalid input: [{'type': 'text', 'text': '${wish}'}]`);
    await expect(ask(openAi)).rejects.toMatchObject({ aiCode: "ai_model_refused" });
    expect(JSON.stringify(log.records)).not.toContain("birthday");
  });

  it("does not send the simpler request again once it was refused", async () => {
    willRefuse(503);
    willRefuse(400);
    await expect(ask(custom)).rejects.toMatchObject({ aiCode: "ai_model_refused" });
    expect(ai.calls.map(({ body }) => "response_format" in body)).toEqual([true, false]);
  });

  it("stops waiting for the next try when it is cancelled", async () => {
    const request = new AbortController();
    willRefuse(529);
    const asked = ask(openAi, { retryDelaysMs: [60_000], signal: request.signal });
    await waitFor(() => ai.calls.length === 1);
    // Aborting right after the answer would miss the wait
    setTimeout(() => request.abort(), 20);
    await expect(asked).rejects.toMatchObject({ aiCode: "ai_unreachable" });
    expect(ai.calls).toHaveLength(1);
  });
});
