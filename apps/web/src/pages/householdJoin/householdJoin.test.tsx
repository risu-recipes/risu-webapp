import type { Household, ReceivedHouseholdInvite } from "@risu/shared/household";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../api/client";
import { HouseholdJoin } from "./householdJoin";

const mocks = vi.hoisted(() => ({
  lookupInvite: vi.fn(),
  acceptInviteByToken: vi.fn(),
  getHousehold: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../api/household", () => ({ lookupInvite: mocks.lookupInvite, acceptInviteByToken: mocks.acceptInviteByToken, getHousehold: mocks.getHousehold, listReceivedInvites: vi.fn() }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const invite: ReceivedHouseholdInvite = { id: "i1", householdName: "Home", invitedBy: "Leo", memberCount: 2, expiresAt: "2026-12-20T12:00:00.000Z" };

const renderJoin = (url = "/household/join?token=abc") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/household/join" element={<HouseholdJoin />} />
        <Route path="/settings/household" element={<p>household settings</p>} />
        <Route path="/" element={<p>start page</p>} />
      </Routes>
    </MemoryRouter>
  );

describe("household join page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.lookupInvite.mockResolvedValue(invite);
    mocks.getHousehold.mockResolvedValue(null);
    mocks.acceptInviteByToken.mockResolvedValue({} as Household);
  });

  it("looks the link up and explains what is shared before anything is joined", async () => {
    renderJoin();
    expect(await screen.findByRole("heading", { name: "Join Leo's household \"Home\"?" })).toBeTruthy();
    expect(mocks.lookupInvite).toHaveBeenCalledWith("abc");
    expect(screen.getByText("The household has 2 members.")).toBeTruthy();
    expect(screen.getByText(/Recipes you set to Household become visible/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("While you're in the household, you share its meal plan and shopping list. Your own plan and list are hidden and come back when you leave.");
    expect(mocks.acceptInviteByToken).not.toHaveBeenCalled();
  });

  it("joins on confirmation and leads to the household", async () => {
    renderJoin();
    fireEvent.click(await screen.findByRole("button", { name: "Join household" }));
    await waitFor(() => expect(mocks.acceptInviteByToken).toHaveBeenCalledWith("abc"));
    expect(await screen.findByText("household settings")).toBeTruthy();
    expect(mocks.toast.success).toHaveBeenCalledWith("You joined Home");
  });

  it("leaves without joining on cancel", async () => {
    renderJoin();
    fireEvent.click(await screen.findByRole("button", { name: "Not now" }));
    expect(await screen.findByText("start page")).toBeTruthy();
    expect(mocks.acceptInviteByToken).not.toHaveBeenCalled();
  });

  it("says an unknown, used or expired link is not valid", async () => {
    mocks.lookupInvite.mockRejectedValue(new ApiRequestError(404, "not_found", "x"));
    renderJoin();
    expect(await screen.findByText("This invite is not valid")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Join household" })).toBeNull();
  });

  it("asks to confirm the email address when the invite waits for that", async () => {
    mocks.lookupInvite.mockRejectedValue(new ApiRequestError(403, "email_not_verified", "x"));
    renderJoin();
    expect(await screen.findByText("Confirm your email address first")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Join household" })).toBeNull();
  });

  it("treats a link without a token as not valid, without asking the server", async () => {
    renderJoin("/household/join");
    expect(await screen.findByText("This invite is not valid")).toBeTruthy();
    expect(mocks.lookupInvite).not.toHaveBeenCalled();
  });

  it("offers to retry when the server cannot be reached", async () => {
    mocks.lookupInvite.mockRejectedValue(new ApiRequestError(0, "network", "x"));
    renderJoin();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("offers to retry when the viewer's household cannot be loaded", async () => {
    mocks.getHousehold.mockRejectedValueOnce(new ApiRequestError(0, "network", "x"));
    renderJoin();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Join Leo's household \"Home\"?" })).toBeTruthy();
    expect(mocks.getHousehold).toHaveBeenCalledTimes(2);
  });

  it("points to the settings for someone who is already in a household", async () => {
    mocks.getHousehold.mockResolvedValue({ id: "h" } as Household);
    renderJoin();
    expect(await screen.findByText("You are already in a household")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open household settings" }).getAttribute("href")).toBe("/settings/household");
  });

  it("keeps the page and shows the reason when joining fails", async () => {
    mocks.acceptInviteByToken.mockRejectedValue(new ApiRequestError(409, "already_in_household", "x"));
    renderJoin();
    fireEvent.click(await screen.findByRole("button", { name: "Join household" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("You are already in a household."));
    expect(screen.getByRole("button", { name: "Join household" })).toBeTruthy();
  });
});
