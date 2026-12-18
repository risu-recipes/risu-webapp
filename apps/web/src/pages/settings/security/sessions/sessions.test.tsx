import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Sessions } from "./sessions";

const mocks = vi.hoisted(() => ({
  listSessions: vi.fn(),
  revokeSession: vi.fn(),
  revokeOtherSessions: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../../api/auth", () => ({
  listSessions: mocks.listSessions,
  revokeSession: mocks.revokeSession,
  revokeOtherSessions: mocks.revokeOtherSessions,
}));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";
const CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36";
const now = new Date().toISOString();
const twoSessions = {
  currentId: "s1",
  sessions: [
    { id: "s1", token: "t1", userAgent: FIREFOX, createdAt: now, updatedAt: now },
    { id: "s2", token: "t2", userAgent: CHROME, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-02T00:00:00Z" },
  ],
};

describe("sessions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listSessions.mockResolvedValue(twoSessions);
    mocks.revokeSession.mockResolvedValue(undefined);
    mocks.revokeOtherSessions.mockResolvedValue(undefined);
  });

  it("marks the current session and offers to end the others", async () => {
    render(<Sessions />);
    expect(await screen.findByText("Firefox on Linux")).toBeTruthy();
    expect(screen.getByText("Chrome on Android")).toBeTruthy();
    expect(screen.getByText("Current")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Log out" })).toHaveLength(1);
  });

  it("ends one session and loads the list again", async () => {
    render(<Sessions />);
    fireEvent.click(await screen.findByRole("button", { name: "Log out" }));
    await waitFor(() => expect(mocks.revokeSession).toHaveBeenCalledWith("t2"));
    await waitFor(() => expect(mocks.listSessions).toHaveBeenCalledTimes(2));
  });

  it("ends all the other sessions", async () => {
    render(<Sessions />);
    fireEvent.click(await screen.findByRole("button", { name: "Log out everywhere else" }));
    await waitFor(() => expect(mocks.revokeOtherSessions).toHaveBeenCalled());
    expect(screen.getByText(/also revokes all your API keys/)).toBeTruthy();
  });

  it("has no log-out-everywhere button with only this session", async () => {
    mocks.listSessions.mockResolvedValue({ currentId: "s1", sessions: [twoSessions.sessions[0]] });
    render(<Sessions />);
    expect(await screen.findByText("Firefox on Linux")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Log out everywhere else" })).toBeNull();
  });

  it("offers to try again when loading failed", async () => {
    mocks.listSessions.mockRejectedValueOnce(new Error("offline"));
    render(<Sessions />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Firefox on Linux")).toBeTruthy();
  });
});
