import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DeleteDialog } from "./deleteDialog";

describe("deleteDialog", () => {
  it("deletes and closes", async () => {
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<DeleteDialog isOpen onClose={onClose} onDelete={onDelete} title="Delete soup?" description="Soup goes away." />);
    expect(screen.getByText("Soup goes away.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("asks for the typed text first when it is given", async () => {
    const onDelete = vi.fn();
    render(<DeleteDialog isOpen onClose={() => {}} onDelete={onDelete} typedName="ada@example.com" />);
    await userEvent.type(screen.getByRole("textbox", { name: "Type \"ada@example.com\" to confirm" }), "ada@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
  });
});
