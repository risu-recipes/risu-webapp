import { useLocation } from "react-router";
import { loginPath } from "../utils/auth/accessRules";

/** The login page that brings a visitor back to the page they are on */
export function useLoginPath(): string {
  const { pathname, search } = useLocation();
  return loginPath(pathname + search);
}
