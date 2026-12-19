import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BackupCodes } from "./backupCodes";

const mocks = vi.hoisted(() => ({ copyText: vi.fn(), saveBlob: vi.fn() }));

vi.mock("../../utils/clipboard", () => ({ copyText: mocks.copyText }));
vi.mock("../../utils/download/saveBlob", () => ({ saveBlob: mocks.saveBlob }));

const codes = ["aaaaa-bbbbb", "ccccc-ddddd"];

describe("backupCodes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists every code", () => {
    render(<BackupCodes codes={codes} />);
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(codes);
  });

  it("copies the codes, one per line", async () => {
    render(<BackupCodes codes={codes} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(mocks.copyText).toHaveBeenCalled());
    expect(mocks.copyText.mock.calls[0][0]).toBe("aaaaa-bbbbb\nccccc-ddddd\n");
  });

  it("downloads them as a text file", async () => {
    render(<BackupCodes codes={codes} />);
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    const [blob, name] = mocks.saveBlob.mock.calls[0] as [Blob, string];
    expect(name).toBe("backup-codes.txt");
    expect(await blob.text()).toBe("aaaaa-bbbbb\nccccc-ddddd\n");
  });
});
