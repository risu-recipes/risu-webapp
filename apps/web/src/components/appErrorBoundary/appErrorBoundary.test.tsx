import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../../i18n/i18n";
import { AppErrorBoundary } from "./appErrorBoundary";

const Broken = ({ error }: { error: Error }): never => {
  throw error;
};

describe("appErrorBoundary", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("shows its children while nothing fails", () => {
    render(<AppErrorBoundary><p>The app</p></AppErrorBoundary>);
    expect(screen.getByText("The app")).toBeTruthy();
  });

  it("shows a translated error screen with Reload, without a router or providers", () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    render(<AppErrorBoundary><Broken error={new Error("boom")} /></AppErrorBoundary>);
    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(reload).toHaveBeenCalled();
  });

  it("says there is a new version when a page's code could not be fetched", () => {
    render(<AppErrorBoundary><Broken error={new Error("Failed to fetch dynamically imported module: /a.js")} /></AppErrorBoundary>);
    expect(screen.getByRole("heading", { name: "There is a new version" })).toBeTruthy();
  });

  it("speaks German when that is the language", async () => {
    await i18n.changeLanguage("de");
    try {
      render(<AppErrorBoundary><Broken error={new Error("boom")} /></AppErrorBoundary>);
      expect(screen.getByRole("heading", { name: "Etwas ist schiefgelaufen" })).toBeTruthy();
    } finally {
      await i18n.changeLanguage("en");
    }
  });
});
