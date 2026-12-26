import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError, reportSessionRejected } from "../api/client";
import { AuthProvider, useAuth } from "./authContext";

const mocks = vi.hoisted(() => ({ getMe: vi.fn(), signOutOfSession: vi.fn(), toast: { danger: vi.fn() } }));

vi.mock("../api/me", () => ({ getMe: mocks.getMe }));
vi.mock("../api/auth", () => ({ signOutOfSession: mocks.signOutOfSession }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const user = { id: "u1", role: "user", displayName: "Jan" };

function Probe() {
  const { user: current, userLoggedIn, isLoading, isAdmin, isBanned, loadFailed, signOut, refresh, retry } = useAuth();
  return (
    <div>
      <p>{isLoading ? "loading" : "ready"}</p>
      <p>{userLoggedIn ? `in:${current?.id}` : "out"}</p>
      <p>{isAdmin ? "admin" : "no admin"}</p>
      <p>{isBanned ? "banned" : "not banned"}</p>
      <p>{loadFailed ? "failed" : "not failed"}</p>
      <button onClick={() => void signOut()}>sign out</button>
      <button onClick={() => void refresh()}>refresh</button>
      <button onClick={() => void retry()}>retry</button>
    </div>
  );
}

const renderProbe = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );

describe("authProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("is loading until the session is read, then has the user", async () => {
    mocks.getMe.mockResolvedValue(user);
    renderProbe();
    expect(screen.getByText("loading")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("ready")).toBeTruthy());
    expect(screen.getByText("in:u1")).toBeTruthy();
    expect(screen.getByText("no admin")).toBeTruthy();
  });

  it("knows an admin", async () => {
    mocks.getMe.mockResolvedValue({ ...user, role: "admin" });
    renderProbe();
    await waitFor(() => expect(screen.getByText("admin")).toBeTruthy());
  });

  it("reads the session again when the API refuses a request, and becomes a visitor once it ended", async () => {
    mocks.getMe.mockResolvedValue(user);
    renderProbe();
    await waitFor(() => expect(screen.getByText("in:u1")).toBeTruthy());
    mocks.getMe.mockResolvedValue(null);
    act(() => {
      reportSessionRejected();
      // A second refusal while the first check runs does not read it again
      reportSessionRejected();
    });
    await waitFor(() => expect(screen.getByText("out")).toBeTruthy());
    expect(mocks.getMe).toHaveBeenCalledTimes(2);
    // Where visitors may stay on the page, nothing else would tell them
    expect(mocks.toast.danger).toHaveBeenCalledWith("You were logged out. Log in again to see your recipes.", expect.objectContaining({ actionProps: expect.objectContaining({ "aria-label": "Log in" }) }));
  });

  it("keeps the same user object when a recheck finds the session unchanged", async () => {
    const seen: unknown[] = [];
    const Watch = () => {
      seen.push(useAuth().user);
      return null;
    };
    mocks.getMe.mockResolvedValue(user);
    render(<AuthProvider><Watch /></AuthProvider>);
    await waitFor(() => expect(seen.at(-1)).toEqual(user));
    const before = seen.at(-1);
    const renders = seen.length;
    mocks.getMe.mockResolvedValue({ ...user });
    act(() => reportSessionRejected());
    await waitFor(() => expect(mocks.getMe).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(seen.at(-1)).toBe(before);
    expect(seen.length).toBe(renders);
    expect(mocks.toast.danger).not.toHaveBeenCalled();
  });

  it("shows the ban once a refused request turns out to be a suspended account", async () => {
    mocks.getMe.mockResolvedValue(user);
    renderProbe();
    await waitFor(() => expect(screen.getByText("in:u1")).toBeTruthy());
    mocks.getMe.mockRejectedValue(new ApiRequestError(403, "forbidden", "This account is banned"));
    act(() => reportSessionRejected());
    await waitFor(() => expect(screen.getByText("banned")).toBeTruthy());
  });

  it("does not read the session again for a visitor", async () => {
    mocks.getMe.mockResolvedValue(null);
    renderProbe();
    await waitFor(() => expect(screen.getByText("out")).toBeTruthy());
    act(() => reportSessionRejected());
    expect(mocks.getMe).toHaveBeenCalledTimes(1);
  });

  it("treats no session as a visitor", async () => {
    mocks.getMe.mockResolvedValue(null);
    renderProbe();
    await waitFor(() => expect(screen.getByText("ready")).toBeTruthy());
    expect(screen.getByText("out")).toBeTruthy();
  });

  it("tells a session it could not read from a visitor", async () => {
    mocks.getMe.mockRejectedValue(new ApiRequestError(500, "internal", "boom"));
    renderProbe();
    await waitFor(() => expect(screen.getByText("ready")).toBeTruthy());
    expect(screen.getByText("failed")).toBeTruthy();
    expect(screen.getByText("not banned")).toBeTruthy();
  });

  it("reads the session again on retry, loading meanwhile", async () => {
    mocks.getMe.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(user);
    renderProbe();
    await waitFor(() => expect(screen.getByText("failed")).toBeTruthy());
    await act(async () => screen.getByText("retry").click());
    await waitFor(() => expect(screen.getByText("in:u1")).toBeTruthy());
    expect(screen.getByText("not failed")).toBeTruthy();
    expect(screen.getByText("ready")).toBeTruthy();
  });

  it("keeps a signed-in user when a later read of the session fails", async () => {
    mocks.getMe.mockResolvedValueOnce(user).mockRejectedValueOnce(new Error("offline"));
    renderProbe();
    await waitFor(() => expect(screen.getByText("in:u1")).toBeTruthy());
    await act(async () => screen.getByText("refresh").click());
    await waitFor(() => expect(screen.getByText("failed")).toBeTruthy());
    expect(screen.getByText("in:u1")).toBeTruthy();
  });

  it("knows a banned account by the 403 of the session", async () => {
    mocks.getMe.mockRejectedValue(new ApiRequestError(403, "forbidden", "This account is banned"));
    renderProbe();
    await waitFor(() => expect(screen.getByText("banned")).toBeTruthy());
    expect(screen.getByText("out")).toBeTruthy();
  });

  it("is not banned when the server is merely unreachable", async () => {
    mocks.getMe.mockRejectedValue(new ApiRequestError(0, "network", "offline"));
    renderProbe();
    await waitFor(() => expect(screen.getByText("ready")).toBeTruthy());
    expect(screen.getByText("not banned")).toBeTruthy();
  });

  it("answers refresh with the user, or the last known one when the session cannot be read", async () => {
    mocks.getMe.mockResolvedValueOnce(null).mockResolvedValueOnce(user).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(null);
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => expect(await result.current.refresh()).toEqual(user));
    await act(async () => expect(await result.current.refresh()).toEqual(user));
    await act(async () => expect(await result.current.refresh()).toBeNull());
  });

  it("reads the user again on refresh", async () => {
    mocks.getMe.mockResolvedValueOnce(null).mockResolvedValueOnce(user);
    renderProbe();
    await waitFor(() => expect(screen.getByText("out")).toBeTruthy());
    await act(async () => screen.getByText("refresh").click());
    await waitFor(() => expect(screen.getByText("in:u1")).toBeTruthy());
  });

  it("keeps the answer of the latest read when an older one arrives after it", async () => {
    const answers: ((answer: unknown) => void)[] = [];
    mocks.getMe.mockResolvedValueOnce(user).mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    let older: Promise<unknown> = Promise.resolve();
    act(() => {
      older = result.current.refresh();
      void result.current.refresh();
    });
    await act(async () => answers[1]({ ...user, theme: "dark" }));
    await act(async () => answers[0]({ ...user, theme: "light" }));
    expect(result.current.user?.theme).toBe("dark");
    expect(await older).toMatchObject({ theme: "dark" });
  });

  it("starts the page over when someone else signed in in another tab", async () => {
    mocks.getMe.mockResolvedValueOnce(user).mockResolvedValue({ ...user, id: "u2" });
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => expect(result.current.user?.id).toBe("u1"));
    await act(() => result.current.refresh());
    expect(reload).toHaveBeenCalledTimes(1);
    expect(result.current.user?.id).toBe("u1");
    vi.unstubAllGlobals();
  });

  it("starts over when somebody signs in after the session ended, so nothing loaded before stays", async () => {
    mocks.getMe.mockResolvedValueOnce(user).mockResolvedValueOnce(null).mockResolvedValue(user);
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await waitFor(() => expect(result.current.user?.id).toBe("u1"));
    act(() => reportSessionRejected());
    await waitFor(() => expect(result.current.user).toBeNull());
    expect(reload).not.toHaveBeenCalled();
    // The login still learns who signed in
    expect(await act(() => result.current.refresh())).toEqual(user);
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  // Before the sign-out test: a page that was left signed out loads anew instead
  it("reads the session again when the browser brings the page back from its cache, and becomes a visitor if it ended", async () => {
    mocks.getMe.mockResolvedValueOnce(user).mockResolvedValue(null);
    renderProbe();
    await waitFor(() => expect(screen.getByText("in:u1")).toBeTruthy());
    const shown = new Event("pageshow");
    Object.defineProperty(shown, "persisted", { value: true });
    act(() => void window.dispatchEvent(shown));
    await waitFor(() => expect(screen.getByText("out")).toBeTruthy());
    expect(mocks.getMe).toHaveBeenCalledTimes(2);
  });

  it("ends the session, forgets what the account left on this device, and reloads the app at the start page", async () => {
    localStorage.setItem("risu.recipeBackups:u1", "[]");
    localStorage.setItem("risu.stepProgress", "{}");
    localStorage.setItem("risu.cookedToday", "{}");
    localStorage.setItem("risu.cookTimers", "{}");
    localStorage.setItem("risu.recipeView", "cards");
    mocks.getMe.mockResolvedValue(user);
    mocks.signOutOfSession.mockResolvedValue(undefined);
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    renderProbe();
    await waitFor(() => expect(screen.getByText("in:u1")).toBeTruthy());
    await act(async () => screen.getByText("sign out").click());
    expect(mocks.signOutOfSession).toHaveBeenCalled();
    expect(Object.keys(localStorage)).toEqual(["risu.recipeView"]);
    expect(assign).toHaveBeenCalledWith("/");
    expect(document.body.hidden).toBe(true);
    document.body.hidden = false;
    vi.unstubAllGlobals();
  });

  it("starts without the steps and timers of the account that was here before, but keeps those of the same one", async () => {
    localStorage.setItem("risu.account", "u1");
    localStorage.setItem("risu.stepProgress", "{}");
    mocks.getMe.mockResolvedValue(user);
    const { unmount } = renderProbe();
    await waitFor(() => expect(screen.getByText("in:u1")).toBeTruthy());
    expect(localStorage.getItem("risu.stepProgress")).toBe("{}");
    unmount();
    mocks.getMe.mockResolvedValue({ ...user, id: "u2" });
    renderProbe();
    await waitFor(() => expect(screen.getByText("in:u2")).toBeTruthy());
    expect(localStorage.getItem("risu.stepProgress")).toBeNull();
    localStorage.clear();
  });
});
