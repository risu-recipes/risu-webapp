import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveBlob } from "./saveBlob";

describe("saveBlob", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    URL.createObjectURL = vi.fn(() => "blob:1");
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => vi.useRealTimers());

  it("clicks a download link with the name and keeps the URL alive for a while (iOS Safari)", () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("codes.txt");
      expect(this.href).toBe("blob:1");
    });
    saveBlob(new Blob(["x"]), "codes.txt");
    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector("a")).toBeNull();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:1");
    click.mockRestore();
  });
});
