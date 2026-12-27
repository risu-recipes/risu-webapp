import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { profilePath } from "@/utils/profile/profilePath";

interface ProfileLinkProps {
  userId: string;
  /** null for the placeholder of deleted accounts */
  username: string | null;
  /** Left out inside Trans, which fills it in */
  children?: ReactNode;
}

export const ProfileLink: FC<ProfileLinkProps> = ({ userId, username, children }) => {
  const path = username === null ? null : profilePath({ id: userId, username });
  return path ? (
    <Link to={path} className="text-link">
      {children}
    </Link>
  ) : (
    <span>{children}</span>
  );
};
