import type { FC } from "react";
import { Avatar } from "@heroui/react";
import { isOwnAvatarUrl } from "@risu/shared/image";
import { User } from "lucide-react";
import { initialsOf } from "../../utils/initials";

interface UserAvatarProps {
  /** The user's `image`; only pictures this server serves are shown, a provider's URL would load from outside */
  image?: string | null;
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export const UserAvatar: FC<UserAvatarProps> = ({ image, name, size, className }) => {
  const initials = initialsOf(name);
  return (
    <Avatar size={size} className={className}>
      <Avatar.Image src={isOwnAvatarUrl(image) ? (image ?? undefined) : undefined} alt="" />
      <Avatar.Fallback>{initials || <User />}</Avatar.Fallback>
    </Avatar>
  );
};
