import { useLocation } from "react-router";
import { loginPath } from "@/utils/auth/accessRules";

export function useLoginPath(): string {
  const { pathname, search } = useLocation();
  return loginPath(pathname + search);
}
