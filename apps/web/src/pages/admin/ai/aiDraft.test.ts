import type { AdminAi } from "@risu/shared/ai";
import { describe, expect, it } from "vitest";
import { ApiRequestError } from "@/api/client";
import { connectionOf, draftOf, fieldOfError, settingsInput, withProvider } from "./aiDraft";

const settings: AdminAi = {
  setup: { provider: "custom", hasKey: true, address: "http://ollama:11434/v1", model: "llama", readsImages: false, enabled: false },
  access: "selected",
  people: [{ id: "u1", name: "Ada" }],
  monthlyLimit: 50,
  usage: [],
};
const { setup } = settings;

describe("aI draft", () => {
  it("starts from what is saved, without a key, and turned on when nothing is", () => {
    expect(draftOf(settings)).toMatchObject({ enabled: false, provider: "custom", apiKey: "", model: "llama", address: "http://ollama:11434/v1" });
    expect(draftOf({ ...settings, setup: null })).toMatchObject({ enabled: true, provider: "openai", model: "", address: "" });
  });

  it("empties the fields for another provider and brings the saved ones back", () => {
    const other = withProvider({ ...draftOf(settings), apiKey: "typed" }, "gemini", setup);
    expect(other).toMatchObject({ provider: "gemini", apiKey: "", address: "", model: "" });
    expect(withProvider(other, "custom", setup)).toMatchObject({ address: "http://ollama:11434/v1", model: "llama" });
  });

  it("needs a key, or the address of an own server", () => {
    expect(connectionOf({ provider: "openai", apiKey: " ", address: "" }, null)).toBeNull();
    expect(connectionOf({ provider: "openai", apiKey: " sk ", address: "x" }, null)).toEqual({ provider: "openai", apiKey: "sk" });
    expect(connectionOf({ provider: "custom", apiKey: "", address: " " }, null)).toBeNull();
    expect(connectionOf({ provider: "custom", apiKey: "", address: " http://a " }, null)).toEqual({ provider: "custom", address: "http://a" });
  });

  it("goes on with the stored key only for its own provider", () => {
    const saved = { ...setup!, provider: "openai" as const, address: null };
    expect(connectionOf({ provider: "openai", apiKey: "", address: "" }, saved)).toEqual({ provider: "openai" });
    expect(connectionOf({ provider: "gemini", apiKey: "", address: "" }, saved)).toBeNull();
  });

  it("sends the people by their id, and nothing without a model", () => {
    expect(settingsInput(draftOf(settings), setup)).toEqual({ provider: "custom", address: "http://ollama:11434/v1", model: "llama", enabled: false, access: "selected", userIds: ["u1"], monthlyLimit: 50 });
    expect(settingsInput({ ...draftOf(settings), model: "" }, setup)).toBeNull();
  });

  it.each([
    ["ai_key_refused", "openai", "apiKey"],
    ["ai_model_refused", "openai", "model"],
    ["invalid_url", "custom", "address"],
    ["ai_unreachable", "custom", "address"],
    ["ai_unreachable", "openai", undefined],
    ["ai_busy", "openai", undefined],
  ] as const)("shows %s of %s at %s", (code, provider, field) => {
    expect(fieldOfError(new ApiRequestError(422, code, "x"), provider)).toBe(field);
  });
});
