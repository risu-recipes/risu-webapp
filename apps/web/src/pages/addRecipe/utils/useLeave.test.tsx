import { fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLeave } from "./useLeave";

const Field = ({ onLeave }: { onLeave: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);
  const leave = useLeave(ref, onLeave);
  return (
    <>
      <div ref={ref} onBlur={leave}>
        <input aria-label="first" />
        <input aria-label="second" />
      </div>
      <button type="button">outside</button>
    </>
  );
};

const wait = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("useLeave", () => {
  const onLeave = vi.fn();
  beforeEach(() => {
    onLeave.mockReset();
    render(<Field onLeave={onLeave} />);
    screen.getByLabelText("first").focus();
  });

  it("tells once the focus is outside, not when it moves inside", async () => {
    screen.getByLabelText("second").focus();
    await wait();
    expect(onLeave).not.toHaveBeenCalled();
    screen.getByRole("button").focus();
    await wait();
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it("waits until the press that took the focus away has ended", async () => {
    const button = screen.getByRole("button");
    fireEvent.pointerDown(button);
    button.focus();
    await wait();
    expect(onLeave).not.toHaveBeenCalled();
    fireEvent.pointerUp(button);
    await wait();
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it("does not tell when the focus came back in the meantime", async () => {
    screen.getByRole("button").focus();
    screen.getByLabelText("second").focus();
    await wait();
    expect(onLeave).not.toHaveBeenCalled();
  });
});
