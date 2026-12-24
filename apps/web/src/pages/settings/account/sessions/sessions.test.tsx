import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

  it("ends all the other sessions after saying that the API keys go too", async () => {
    render(<Sessions />);
    expect(await screen.findByText(/also revokes all your API keys/)).toBeTruthy();
    fireEvent.click(screen.getByRole("option", { name: "Log out everywhere else" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain("Your other device is logged out, and all your API keys are revoked.");
    expect(mocks.revokeOtherSessions).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Log out everywhere else" }));
    await waitFor(() => expect(mocks.revokeOtherSessions).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("keeps the other sessions when the question is cancelled", async () => {
    render(<Sessions />);
    fireEvent.click(await screen.findByRole("option", { name: "Log out everywhere else" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(mocks.revokeOtherSessions).not.toHaveBeenCalled();
  });

  it("has no log-out-everywhere button with only this session", async () => {
    mocks.listSessions.mockResolvedValue({ currentId: "s1", sessions: [twoSessions.sessions[0]] });
    render(<Sessions />);
    expect(await screen.findByText("Firefox on Linux")).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Log out everywhere else" })).toBeNull();
  });

  it("offers to try again when loading failed", async () => {
    mocks.listSessions.mockRejectedValueOnce(new Error("offline"));
    render(<Sessions />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Firefox on Linux")).toBeTruthy();
  });

  describe("with many sessions", () => {
    const many = (total: number, currentIndex = 0) => ({
      currentId: `s${currentIndex}`,
      sessions: Array.from({ length: total }, (_, index) => ({
        id: `s${index}`,
        token: `t${index}`,
        userAgent: index === currentIndex ? FIREFOX : CHROME,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: new Date(Date.now() - index * 3_600_000).toISOString(),
      })),
    });

    it("shows five rows and a button with the count", async () => {
      mocks.listSessions.mockResolvedValue(many(8));
      render(<Sessions />);
      expect(await screen.findByRole("button", { name: "Show all 8 sessions" })).toBeTruthy();
      expect(screen.getAllByRole("button", { name: "Log out" })).toHaveLength(4);
      expect(screen.getByText("Current")).toBeTruthy();
    });

    it("keeps the current session visible even when it is the oldest", async () => {
      mocks.listSessions.mockResolvedValue(many(8, 7));
      render(<Sessions />);
      expect(await screen.findByText("Firefox on Linux")).toBeTruthy();
      expect(screen.getByText("Current")).toBeTruthy();
    });

    it("shows all of them after pressing the button", async () => {
      mocks.listSessions.mockResolvedValue(many(8));
      render(<Sessions />);
      fireEvent.click(await screen.findByRole("button", { name: "Show all 8 sessions" }));
      expect(screen.getAllByRole("button", { name: "Log out" })).toHaveLength(7);
      expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
    });

    it("has no button with five sessions or fewer", async () => {
      mocks.listSessions.mockResolvedValue(many(5));
      render(<Sessions />);
      expect(await screen.findAllByRole("button", { name: "Log out" })).toHaveLength(4);
      expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
    });

    it("still logs out a session after expanding", async () => {
      mocks.listSessions.mockResolvedValue(many(8));
      render(<Sessions />);
      fireEvent.click(await screen.findByRole("button", { name: "Show all 8 sessions" }));
      fireEvent.click(screen.getAllByRole("button", { name: "Log out" })[6]);
      await waitFor(() => expect(mocks.revokeSession).toHaveBeenCalledWith("t7"));
    });
  });
});
