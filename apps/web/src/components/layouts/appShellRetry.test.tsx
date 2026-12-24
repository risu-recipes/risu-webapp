import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AuthProvider } from "@/contexts/authContext";
import { testInstance } from "@/test/instanceFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { AppShell } from "./appShell";

const mocks = vi.hoisted(() => ({ getMe: vi.fn(), getInstance: vi.fn() }));

vi.mock("@/api/me", () => ({ getMe: mocks.getMe }));
vi.mock("@/api/instance", () => ({ getInstance: mocks.getInstance }));
vi.mock("../navigation/topNav", () => ({ TopNav: () => null }));
vi.mock("../navigation/tabBar", () => ({ TabBar: () => null }));

it("brings a visitor of a private instance to the login after an offline start", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.getMe.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(null);
  // Slower than the session, which must not decide alone
  mocks.getInstance.mockRejectedValueOnce(new Error("offline")).mockImplementation(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    return testInstance({ publicContent: false });
  });
  const visited: string[] = [];
  const { router } = renderWithProviders(<AuthProvider><AppShell /></AuthProvider>, { route: "/", path: "*" });
  router.subscribe((state) => visited.push(state.location.pathname));
  await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
  await vi.waitFor(() => expect(router.state.location.pathname).toBe("/login"));
  expect(visited).not.toContain("/discover");
});
