import type { ConsentResult } from "@risu/shared/mcpAccess";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { testInstance } from "@/test/instanceFixtures";
import { Connect } from "./connect";
import { ConnectDone, redirectDelayMs } from "./connectDone";
import { ConnectErrorPage } from "./connectError";

const mocks = vi.hoisted(() => ({
  getConnectRequest: vi.fn(),
  allowConnect: vi.fn(),
  denyConnect: vi.fn(),
  signOutOfSession: vi.fn(),
  assign: vi.fn(),
  isAdmin: false,
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/api/oauth", () => ({ getConnectRequest: mocks.getConnectRequest, allowConnect: mocks.allowConnect, denyConnect: mocks.denyConnect }));
vi.mock("@/api/auth", () => ({ signOutOfSession: mocks.signOutOfSession }));
vi.mock("@/hooks/useInstance", () => ({ useInstance: () => ({ instance: testInstance(), isLoading: false, isError: false }) }));
vi.mock("@/contexts/authContext", () => ({
  useAuth: () => ({ user: { id: "u1", name: "Ada Lovelace", username: "ada", image: null }, isAdmin: mocks.isAdmin }),
}));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const request = { clientName: "Claude", redirectHost: "claude.ai" };
const result: ConsentResult = {
  redirectTo: "https://claude.ai/api/mcp/auth_callback?code=abc&state=xyz",
  redirectHost: "claude.ai",
  clientName: "Claude",
  scopes: ["recipes:read", "recipes:write", "household:read"],
  expiresAt: "2027-12-18T12:00:00.000Z",
};

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/connect" element={<Connect />} />
        <Route path="/connect/error" element={<ConnectErrorPage />} />
        <Route path="/settings/mcp" element={<p>settings</p>} />
      </Routes>
    </MemoryRouter>
  );

describe("consent page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("location", { ...window.location, assign: mocks.assign });
    mocks.isAdmin = false;
    mocks.getConnectRequest.mockResolvedValue(request);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("shows who asks, who is signed in, the defaults per area and where the browser goes back to", async () => {
    renderAt("/connect?request=req1");
    expect(await screen.findByRole("heading", { name: "Claude wants access" })).toBeTruthy();
    expect(mocks.getConnectRequest).toHaveBeenCalledWith("req1");
    expect(screen.getByText(/as Ada Lovelace \(@/)).toBeTruthy();
    const levelOf = (area: string) => within(screen.getByRole("radiogroup", { name: area })).getByRole("radio", { checked: true }).textContent;
    expect(levelOf("Recipes")).toBe("Edit");
    expect(levelOf("Meal plan")).toBe("Edit");
    expect(levelOf("Shopping list")).toBe("Edit");
    expect(levelOf("Household")).toBe("Read");
    expect(levelOf("Notifications")).toBe("Read");
    expect(levelOf("Profile")).toBe("Read");
    expect(levelOf("Share links")).toBe("Off");
    expect(levelOf("Access")).toBe("Custom");
    expect(screen.queryByRole("radiogroup", { name: "Admin area" })).toBeNull();
    expect(screen.getByText("Only allow it if you started this connection.")).toBeTruthy();
    expect(screen.getByTestId("redirect-host").textContent).toBe("claude.ai");
  });

  it("isolates the app name so right-to-left text cannot reorder the words around it", async () => {
    mocks.getConnectRequest.mockResolvedValue({ clientName: "تطبيق الوصفات", redirectHost: "claude.ai" });
    renderAt("/connect?request=req1");
    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.querySelector("bdi")?.textContent).toBe("تطبيق الوصفات");
  });

  it("allows the chosen areas for a year and shows what was allowed", async () => {
    mocks.allowConnect.mockResolvedValue(result);
    renderAt("/connect?request=req1");
    await userEvent.click(within(await screen.findByRole("radiogroup", { name: "Shopping list" })).getByRole("radio", { name: "Off" }));
    await userEvent.click(screen.getByRole("button", { name: "Allow" }));
    await waitFor(() => expect(mocks.allowConnect).toHaveBeenCalled());
    const [id, input] = mocks.allowConnect.mock.calls[0]!;
    expect(id).toBe("req1");
    expect(input.days).toBe(365);
    expect(input.scopes).toEqual(expect.arrayContaining(["recipes:write", "meal_plan:write", "household:read", "profile:read", "notifications:read"]));
    expect(input.scopes.some((scope: string) => scope.startsWith("shopping_list") || scope.startsWith("share_links"))).toBe(false);
    expect(await screen.findByRole("heading", { name: "Claude is connected" })).toBeTruthy();
  });

  it("sets every area at once, and comes back to the own choice with Custom", async () => {
    mocks.allowConnect.mockResolvedValue(result);
    renderAt("/connect?request=req1");
    const presets = within(await screen.findByRole("radiogroup", { name: "Access" }));
    await userEvent.click(presets.getByRole("radio", { name: "Read only" }));
    const levels = () => ["Recipes", "Household", "Share links"].map((area) => within(screen.getByRole("radiogroup", { name: area })).getByRole("radio", { checked: true }).textContent);
    expect(levels()).toEqual(["Read", "Read", "Read"]);
    await userEvent.click(presets.getByRole("radio", { name: "Custom" }));
    expect(levels()).toEqual(["Edit", "Read", "Off"]);
    await userEvent.click(presets.getByRole("radio", { name: "Read only" }));
    await userEvent.click(screen.getByRole("button", { name: "Allow" }));
    await waitFor(() => expect(mocks.allowConnect).toHaveBeenCalled());
    expect(mocks.allowConnect.mock.calls[0]![1].scopes.every((scope: string) => scope.endsWith(":read"))).toBe(true);
  });

  it("explains the levels only when asked", async () => {
    renderAt("/connect?request=req1");
    const more = await screen.findByRole("button", { name: "What each level allows" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/See the list. Cannot add or tick off items/)).toBeTruthy();
  });

  it("cancels and sends the browser back to the app with the refusal", async () => {
    mocks.denyConnect.mockResolvedValue({ redirectTo: "https://claude.ai/cb?error=access_denied" });
    renderAt("/connect?request=req1");
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith("https://claude.ai/cb?error=access_denied"));
    expect(mocks.denyConnect).toHaveBeenCalledWith("req1");
  });

  it("signs out for \"Not you?\" and comes back to the consent page after the next login", async () => {
    mocks.signOutOfSession.mockResolvedValue(undefined);
    localStorage.setItem("risu.stepProgress", "{}");
    renderAt("/connect?request=req1");
    await userEvent.click(await screen.findByRole("button", { name: "Not you?" }));
    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith("/login?returnTo=%2Fconnect%3Frequest%3Dreq1"));
    expect(mocks.signOutOfSession).toHaveBeenCalled();
    expect(localStorage.getItem("risu.stepProgress")).toBeNull();
  });

  it("offers nothing to allow when every area is off", async () => {
    renderAt("/connect?request=req1");
    for (const area of ["Recipes", "Meal plan", "Shopping list", "Household", "Notifications", "Profile"]) {
      await userEvent.click(within(await screen.findByRole("radiogroup", { name: area })).getByRole("radio", { name: "Off" }));
    }
    expect(screen.getByText("Turn on at least one area.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Allow" }).hasAttribute("disabled") || screen.getByRole("button", { name: "Allow" }).getAttribute("aria-disabled") === "true").toBe(true);
  });

  it("shows admins the admin area, off by default, and wants an end for it", async () => {
    mocks.isAdmin = true;
    renderAt("/connect?request=req1");
    const admin = await screen.findByRole("radiogroup", { name: "Admin area" });
    expect(within(admin).getByRole("radio", { checked: true }).textContent).toBe("Off");
    await userEvent.click(within(admin).getByRole("radio", { name: "Read" }));
    await userEvent.click(screen.getByRole("button", { name: /Access ends/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Never" }));
    expect(await screen.findByText("Admin access needs an end date.")).toBeTruthy();
  });

  it("says when the request expired or connecting AIs is off", async () => {
    mocks.getConnectRequest.mockRejectedValueOnce(new ApiRequestError(404, "not_found", "Not found"));
    const { unmount } = renderAt("/connect?request=old");
    expect(await screen.findByText("This connection request has expired. Start again from the app.")).toBeTruthy();
    unmount();
    mocks.getConnectRequest.mockRejectedValueOnce(new ApiRequestError(404, "mcp_disabled", "Off"));
    renderAt("/connect?request=req1");
    expect(await screen.findByText("The admin turned off connecting AIs on this instance.")).toBeTruthy();
  });

  it("offers to try again when the request could not be read", async () => {
    mocks.getConnectRequest.mockRejectedValueOnce(new Error("offline"));
    renderAt("/connect?request=req1");
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Claude wants access" })).toBeTruthy();
  });
});

describe("connected page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("goes back to the app by itself after a moment", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    vi.useFakeTimers();
    render(
      <MemoryRouter>
        <ConnectDone result={result} />
      </MemoryRouter>
    );
    act(() => vi.advanceTimersByTime(redirectDelayMs - 100));
    expect(assign).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(100));
    expect(assign).toHaveBeenCalledWith(result.redirectTo);
  });

  it("lists what the app may do and when access ends, with a link to the settings", () => {
    vi.stubGlobal("location", { ...window.location, assign: vi.fn() });
    render(
      <MemoryRouter>
        <ConnectDone result={{ ...result, expiresAt: null }} />
      </MemoryRouter>
    );
    expect(screen.getByText(/Going back to claude.ai/)).toBeTruthy();
    const list = screen.getByRole("list");
    expect(list.textContent).toContain("Recipes");
    expect(list.textContent).toContain("Edit");
    expect(list.textContent).toContain("Household");
    expect(list.textContent).not.toContain("Shopping list");
    expect(screen.getByText("Access does not end until you disconnect it.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Settings, Connect an AI" }).getAttribute("href")).toBe("/settings/mcp");
  });

  it("names a loopback address or an app's scheme as where it goes back to", () => {
    vi.stubGlobal("location", { ...window.location, assign: vi.fn() });
    const { unmount } = render(
      <MemoryRouter>
        <ConnectDone result={{ ...result, redirectTo: "http://127.0.0.1:3118/callback?code=a", redirectHost: "127.0.0.1:3118" }} />
      </MemoryRouter>
    );
    expect(screen.getByText(/Going back to 127.0.0.1:3118/)).toBeTruthy();
    unmount();
    render(
      <MemoryRouter>
        <ConnectDone result={{ ...result, redirectTo: "cursor://anysphere.cursor-mcp/cb?code=a", redirectHost: "cursor://anysphere.cursor-mcp" }} />
      </MemoryRouter>
    );
    expect(screen.getByText(/Going back to cursor:\/\/anysphere.cursor-mcp/)).toBeTruthy();
  });
});

describe("connect error page", () => {
  it("explains why and lists the other reasons, without a way to the app", () => {
    renderAt("/connect/error?reason=invalid_redirect");
    expect(screen.getByRole("heading", { name: "The app can't connect" })).toBeTruthy();
    expect(screen.getByText("The app asked to be sent back to an address it did not register.")).toBeTruthy();
    expect(screen.getByText("You chose Cancel. Nothing was shared.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to my recipes" }).getAttribute("href")).toBe("/");
  });

  it("names the address from the settings when the app was given another one", () => {
    renderAt("/connect/error?reason=invalid_resource");
    expect(screen.getByText(/add it again with the address from Settings, Connect an AI: https:\/\/recipes\.example\.com\/api\/v1\/mcp$/)).toBeTruthy();
  });

  it("treats an unknown reason as an expired request", () => {
    renderAt("/connect/error?reason=whatever");
    expect(screen.getByText("This connection request has expired. Start again from the app.")).toBeTruthy();
  });
});
