import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderHookWithProviders } from "@/test/renderWithProviders";
import { useStartCooking } from "./useStartCooking";

describe("useStartCooking", () => {
  it("opens cooking mode as the next history entry, and leaves the steps tab in the entry of the recipe", async () => {
    const { result, router } = renderHookWithProviders(() => useStartCooking("/recipe/r1/cook"), {
      route: "/recipe/r1?have=egg",
      path: "/recipe/:id",
      otherRoutes: { "/recipe/:id/cook": "Cooking mode" },
    });
    act(() => result.current());
    expect(router.state.location.pathname).toBe("/recipe/r1/cook");
    expect(router.state.historyAction).toBe("PUSH");

    // One step back is the recipe, with the steps open and what else its address held
    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe("/recipe/r1");
    expect(router.state.location.search).toBe("?have=egg&tab=steps");
  });
});
