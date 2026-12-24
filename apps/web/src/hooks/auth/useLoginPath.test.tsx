import type { PropsWithChildren } from "react";
import { renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { useLoginPath } from "./useLoginPath";

const at = (url: string) => ({ children }: PropsWithChildren) => <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>;

describe("useLoginPath", () => {
  it("returns to the current page with its query", () => {
    const { result } = renderHook(() => useLoginPath(), { wrapper: at("/recipe/r1?servings=4") });
    expect(result.current).toBe("/login?returnTo=%2Frecipe%2Fr1%3Fservings%3D4");
  });

  it("needs no way back from the start page", () => {
    const { result } = renderHook(() => useLoginPath(), { wrapper: at("/") });
    expect(result.current).toBe("/login");
  });
});
