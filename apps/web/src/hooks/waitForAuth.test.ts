import { renderHook, waitFor } from "@testing-library/react";
import { useCallback } from "react";
import { describe, expect, it, vi } from "vitest";
import { useAsync } from "./useAsync";
import { waitForAuth } from "./waitForAuth";

describe("waitForAuth", () => {
  it("keeps a useAsync load pending until its identity changes to a real load", async () => {
    const real = vi.fn().mockResolvedValue("done");
    const { result, rerender } = renderHook(
      ({ isReady }) => {
        const load = useCallback(() => (isReady ? real() : waitForAuth()), [isReady]);
        return useAsync(load);
      },
      { initialProps: { isReady: false } }
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(result.current.isLoading).toBe(true);
    expect(real).not.toHaveBeenCalled();
    rerender({ isReady: true });
    await waitFor(() => expect(result.current.data).toBe("done"));
  });
});
