import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/renderWithProviders";
import { CommunityInvite } from "./communityInvite";

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: null }) }));

it("explains the invite of a community and offers the link to copy", () => {
  window.history.replaceState(null, "", "/community/token123");
  renderWithProviders(<CommunityInvite />, { route: "/community/token123" });
  expect(screen.getByText(/paste it there/)).toBeTruthy();
  expect(screen.getByRole("group", { name: "Invite link" }).textContent).toContain("/community/token123");
});
