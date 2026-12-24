import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { CodeInput } from "./codeInput";

// The field asks for its layout to place the caret, which jsdom does not have
document.elementFromPoint ??= () => null;

const Code = ({ onComplete }: { onComplete: (code: string) => void }) => {
  const [code, setCode] = useState("");
  return <CodeInput label="Code" value={code} onChange={setCode} onComplete={onComplete} isDisabled={false} isInvalid={false} />;
};

describe("codeInput", () => {
  it("tells when the sixth digit is typed", async () => {
    const onComplete = vi.fn();
    render(<Code onComplete={onComplete} />);
    const field = screen.getByRole("textbox", { name: "Code" });
    await userEvent.type(field, "12345");
    expect(onComplete).not.toHaveBeenCalled();
    await userEvent.type(field, "6");
    expect(onComplete).toHaveBeenCalledWith("123456");
  });
});
