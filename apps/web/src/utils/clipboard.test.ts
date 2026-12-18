import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyText } from "./clipboard";

const mocks = vi.hoisted(() => ({ toast: { success: vi.fn(), danger: vi.fn() } }));

vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const messages = { success: "Copied", failure: "Not copied" };

describe("copyText", () => {
  const writeText = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("navigator", { clipboard: { writeText } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("copies and confirms", async () => {
    writeText.mockResolvedValue(undefined);
    expect(await copyText("abc", messages)).toBe(true);
    expect(writeText).toHaveBeenCalledWith("abc");
    expect(mocks.toast.success).toHaveBeenCalledWith("Copied");
  });

  it("tells when the browser refuses", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    expect(await copyText("abc", messages)).toBe(false);
    expect(mocks.toast.danger).toHaveBeenCalledWith("Not copied");
  });
});
