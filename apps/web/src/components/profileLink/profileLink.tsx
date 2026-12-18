import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { profilePath } from "../../utils/profile/profilePath";

interface ProfileLinkProps {
  userId: string;
  /** Null when the person has no profile (the placeholder of deleted accounts) */
  username: string | null;
  /** The name; left out when used as a `Trans` component, which fills it in */
  children?: ReactNode;
}

/** A person's name that leads to their profile, or plain text when there is none. */
export const ProfileLink: FC<ProfileLinkProps> = ({ userId, username, children }) => {
  const path = username === null ? null : profilePath({ id: userId, username });
  return path ? (
    <Link to={path} className="text-accent-ink font-medium">
      {children}
    </Link>
  ) : (
    <span>{children}</span>
  );
};
