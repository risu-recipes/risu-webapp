import type { FC } from "react";
import { Navigate, useLocation } from "react-router";

/**
 * `/settings/security` (and below) became part of the account page. Old confirmation emails and bookmarks still point there,
 * so they move on with the query string (`?error=...` from a provider link) and the hash intact.
 */
export const SecurityRedirect: FC = () => {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={{ pathname: pathname.replace(/^\/settings\/security/, "/settings/account"), search, hash }} replace />;
};
