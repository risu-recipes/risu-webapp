import type { FC, PropsWithChildren } from "react";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { rememberListCount } from "@/utils/rememberedListCount";
import { usePlanWeeks } from "./usePlanWeeks";

const at = (key: string): FC<PropsWithChildren> => ({ children }) => <MemoryRouter initialEntries={[{ pathname: "/meal-plan", key }]}>{children}</MemoryRouter>;

describe("usePlanWeeks", () => {
  beforeEach(() => sessionStorage.clear());

  it("starts with two weeks and adds two more at a time", () => {
    const { result } = renderHook(usePlanWeeks, { wrapper: at("a") });
    expect(result.current.weeks).toBe(2);
    act(() => result.current.showMore());
    expect(result.current.weeks).toBe(4);
  });

  it("has as many weeks as before on the way back from a recipe, and starts over on a new visit", () => {
    const first = renderHook(usePlanWeeks, { wrapper: at("a") });
    act(() => first.result.current.showMore());
    first.unmount();
    expect(renderHook(usePlanWeeks, { wrapper: at("a") }).result.current.weeks).toBe(4);
    expect(renderHook(usePlanWeeks, { wrapper: at("b") }).result.current.weeks).toBe(2);
  });

  it("does not take the number of cards of the recipe list for its weeks: both pages have the same key after loading the app", () => {
    rememberListCount("default", 300);
    expect(renderHook(usePlanWeeks, { wrapper: at("default") }).result.current.weeks).toBe(2);
  });
});
