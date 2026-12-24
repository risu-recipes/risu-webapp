import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { THEME_COLORS, useThemeColor } from "./useThemeColor";

const colors = () => [...document.querySelectorAll("meta[name=\"theme-color\"]")].map((meta) => meta.getAttribute("content"));

describe("useThemeColor", () => {
  beforeEach(() => {
    document.head.innerHTML = "<meta name=\"theme-color\" media=\"(prefers-color-scheme: light)\" content=\"#000000\"><meta name=\"theme-color\" media=\"(prefers-color-scheme: dark)\" content=\"#000000\">";
  });
  afterEach(() => {
    document.head.innerHTML = "";
    document.documentElement.removeAttribute("data-theme");
  });

  it("sets the colour of the theme that is shown", () => {
    document.documentElement.setAttribute("data-theme", "light");
    renderHook(() => useThemeColor());
    expect(colors()).toEqual([THEME_COLORS.light, THEME_COLORS.light]);
  });

  it("follows the theme when it changes after mount", async () => {
    document.documentElement.setAttribute("data-theme", "light");
    renderHook(() => useThemeColor());
    document.documentElement.setAttribute("data-theme", "dark");
    await waitFor(() => expect(colors()).toEqual([THEME_COLORS.dark, THEME_COLORS.dark]));
  });

  it("leaves the colour alone until the theme is known", () => {
    renderHook(() => useThemeColor());
    expect(colors()).toEqual(["#000000", "#000000"]);
  });

  it("stops following the theme once unmounted", async () => {
    document.documentElement.setAttribute("data-theme", "light");
    const { unmount } = renderHook(() => useThemeColor());
    unmount();
    document.documentElement.setAttribute("data-theme", "dark");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(colors()).toEqual([THEME_COLORS.light, THEME_COLORS.light]);
  });
});
