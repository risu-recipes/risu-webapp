import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BackupCodes } from "./backupCodes";

const mocks = vi.hoisted(() => ({ copyText: vi.fn(), downloadText: vi.fn() }));

vi.mock("../../utils/clipboard", () => ({ copyText: mocks.copyText }));
vi.mock("../../utils/downloadText", () => ({ downloadText: mocks.downloadText }));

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

  it("downloads them as a text file", () => {
    render(<BackupCodes codes={codes} />);
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    expect(mocks.downloadText).toHaveBeenCalledWith("backup-codes.txt", "aaaaa-bbbbb\nccccc-ddddd\n");
  });
});
