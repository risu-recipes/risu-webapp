import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { QrCode } from "./qrCode";

const mocks = vi.hoisted(() => ({ toDataURL: vi.fn() }));

vi.mock("qrcode", () => ({ default: { toDataURL: mocks.toDataURL } }));

describe("qrCode", () => {
  it("draws the value as a picture with a description", async () => {
    mocks.toDataURL.mockResolvedValue("data:image/png;base64,AAAA");
    const { container } = render(<QrCode value="otpauth://totp/x?secret=ABC" label="QR code" />);
    await waitFor(() => expect(container.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,AAAA"));
    expect(container.querySelector("img")?.getAttribute("alt")).toBe("QR code");
    expect(mocks.toDataURL).toHaveBeenCalledWith("otpauth://totp/x?secret=ABC", expect.objectContaining({ errorCorrectionLevel: "M" }));
  });
});
