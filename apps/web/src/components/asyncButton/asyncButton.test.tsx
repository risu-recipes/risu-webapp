import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useToastAction } from "../../hooks/useToastAction";
import { AsyncButton } from "./asyncButton";

const pair = { finish: () => {} };
const start = vi.fn(() => new Promise<void>((resolve) => {
  pair.finish = resolve;
}));

/** Two buttons with one pending state, as in a sheet with two actions */
const Pair = () => {
  const { isPending, run } = useToastAction();
  const go = () => run(start, { failure: "Failed" });
  return (
    <>
      <AsyncButton isDisabled={isPending} onPress={go}>One</AsyncButton>
      <AsyncButton isDisabled={isPending} onPress={go}>Two</AsyncButton>
    </>
  );
};

describe("async button", () => {
  it("shows the spinner on the pressed button only, and disables the other meanwhile", async () => {
    render(<Pair />);
    const [one, two] = [screen.getByRole<HTMLButtonElement>("button", { name: /One/ }), screen.getByRole<HTMLButtonElement>("button", { name: /Two/ })];
    await userEvent.click(one);
    expect(one.getAttribute("data-pending")).toBe("true");
    expect(one.disabled).toBe(false);
    expect(two.getAttribute("data-pending")).toBeNull();
    expect(two.disabled).toBe(true);
    // Pressing again while it runs does nothing
    await userEvent.click(one);
    expect(start).toHaveBeenCalledTimes(1);
    await act(async () => pair.finish());
    expect(one.getAttribute("data-pending")).toBeNull();
    expect(two.disabled).toBe(false);
  });
});
