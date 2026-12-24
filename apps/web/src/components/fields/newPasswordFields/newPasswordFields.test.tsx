import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NewPasswordFields } from "./newPasswordFields";

const props = { password: "", onPasswordChange: () => {}, confirmPassword: "", onConfirmPasswordChange: () => {}, errors: { password: "", confirmPassword: "" } };

describe("newPasswordFields", () => {
  it("asks for the password twice and says what it needs", () => {
    render(<NewPasswordFields {...props} errors={{ password: "", confirmPassword: "Passwords do not match" }} />);
    expect(screen.getByLabelText("Password")).toBeTruthy();
    expect(screen.getByLabelText("Repeat password")).toBeTruthy();
    expect(screen.getByText("At least 8 characters.")).toBeTruthy();
    expect(screen.getByText("Passwords do not match")).toBeTruthy();
  });

  it("asks for a new one on a reset", () => {
    render(<NewPasswordFields {...props} isReset />);
    expect(screen.getByLabelText("New password")).toBeTruthy();
    expect(screen.getByLabelText("Repeat new password")).toBeTruthy();
  });
});
