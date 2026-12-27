import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AddItemForm } from "./addItemForm";

const field = () => screen.getByLabelText("Add an item") as HTMLInputElement;

describe("addItemForm", () => {
  it("adds the parsed item and clears the input once it is saved", async () => {
    const onAdd = vi.fn().mockResolvedValue(true);
    render(<AddItemForm onAdd={onAdd} />);
    await userEvent.type(field(), "500g Mehl{Enter}");
    expect(onAdd).toHaveBeenCalledWith({ name: "Mehl", amount: 500, unit: "g" });
    await waitFor(() => expect(field().value).toBe(""));
  });

  it("adds an item only once when it is submitted again while saving", async () => {
    let finish = (_saved: boolean) => {};
    const onAdd = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    render(<AddItemForm onAdd={onAdd} />);
    await userEvent.type(field(), "Milk{Enter}");
    await userEvent.type(field(), "{Enter}");
    expect(onAdd).toHaveBeenCalledTimes(1);
    finish(true);
    await waitFor(() => expect(field().value).toBe(""));
  });

  it("keeps the next item when it is typed while the first is saving", async () => {
    let finish = (_saved: boolean) => {};
    render(<AddItemForm onAdd={() => new Promise<boolean>((resolve) => (finish = resolve))} />);
    await userEvent.type(field(), "Milk{Enter}");
    await userEvent.clear(field());
    await userEvent.type(field(), "Eggs");
    await act(async () => finish(true));
    expect(field().value).toBe("Eggs");
  });

  it("keeps the text when the item could not be saved", async () => {
    const onAdd = vi.fn().mockResolvedValue(false);
    render(<AddItemForm onAdd={onAdd} />);
    await userEvent.type(field(), "Milk{Enter}");
    await waitFor(() => expect(onAdd).toHaveBeenCalled());
    expect(field().value).toBe("Milk");
  });
});
