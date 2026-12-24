import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyText, readClipboard } from "./clipboard";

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

  it("tells when the browser refuses and the fallback does too", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    document.execCommand = vi.fn().mockReturnValue(false);
    expect(await copyText("abc", messages)).toBe(false);
    expect(mocks.toast.danger).toHaveBeenCalledWith("Not copied");
  });

  describe("without the clipboard API (plain http)", () => {
    const execCommand = vi.fn();

    beforeEach(() => {
      vi.stubGlobal("navigator", {});
      document.execCommand = execCommand;
    });

    it("copies through a hidden textarea and removes it again", async () => {
      let copied = "";
      execCommand.mockImplementation(() => {
        copied = document.querySelector("textarea")?.value ?? "";
        return true;
      });
      expect(await copyText("abc", messages)).toBe(true);
      expect(execCommand).toHaveBeenCalledWith("copy");
      expect(copied).toBe("abc");
      expect(document.querySelector("textarea")).toBeNull();
      expect(mocks.toast.success).toHaveBeenCalledWith("Copied");
    });

    it("falls back when writeText throws", async () => {
      vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
      execCommand.mockReturnValue(true);
      expect(await copyText("abc", messages)).toBe(true);
      expect(execCommand).toHaveBeenCalledWith("copy");
    });

    it("tells when that fails too", async () => {
      execCommand.mockReturnValue(false);
      expect(await copyText("abc", messages)).toBe(false);
      expect(mocks.toast.danger).toHaveBeenCalledWith("Not copied");
      expect(document.querySelector("textarea")).toBeNull();
    });

    it("tells when execCommand throws", async () => {
      execCommand.mockImplementation(() => {
        throw new Error("no");
      });
      expect(await copyText("abc", messages)).toBe(false);
    });
  });
});

describe("readClipboard", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("gives the text, and null when there is none or it cannot be read", async () => {
    const readText = vi.fn().mockResolvedValueOnce(" abc\n").mockResolvedValueOnce(" ").mockRejectedValueOnce(new Error("denied"));
    vi.stubGlobal("navigator", { clipboard: { readText } });
    expect(await readClipboard()).toBe("abc");
    expect(await readClipboard()).toBeNull();
    expect(await readClipboard()).toBeNull();
    // Over plain http there is no clipboard at all
    vi.stubGlobal("navigator", {});
    expect(await readClipboard()).toBeNull();
  });
});
