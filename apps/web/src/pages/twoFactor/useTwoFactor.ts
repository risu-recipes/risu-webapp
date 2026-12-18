import { useState } from "react";
import { verifyTwoFactor } from "../../api/auth";
import { useAuth } from "../../contexts/authContext";
import { useAuthAction } from "../../hooks/useAuthAction";
import { isCodeComplete } from "../../utils/auth/twoFactorCode";
import { assertSignedIn } from "../login/authErrorMessage";

/** The second step of a sign-in: the code from the app, or a backup code, sent once it is complete. */
export function useTwoFactor() {
  const { refresh } = useAuth();
  const { isPending, error, run, clearError } = useAuthAction();
  const [code, setCode] = useState("");
  const [isBackup, setIsBackup] = useState(false);

  /** Sends the code; the page moves on when the session is read. A wrong code is cleared for the next try. */
  const verify = async (value: string) => {
    if (!isCodeComplete(value, isBackup)) return;
    const done = await run(async () => {
      await verifyTwoFactor(value, isBackup ? "backup" : "totp");
      assertSignedIn(await refresh());
    });
    if (!done) setCode("");
  };

  const changeCode = (value: string) => {
    setCode(value);
    if (error) clearError();
  };

  const toggleBackup = () => {
    setIsBackup((backup) => !backup);
    setCode("");
    clearError();
  };

  return { code, isBackup, isPending, error, changeCode, verify, toggleBackup };
}
