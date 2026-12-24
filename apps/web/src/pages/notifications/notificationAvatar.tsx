import type { FC } from "react";
import { Avatar } from "@heroui/react";
import { ShieldAlert } from "lucide-react";
import { UserAvatar } from "@/components/badges/userAvatar/userAvatar";

/** The person behind a notification, or a shield for the ones from the instance itself. */
export const NotificationAvatar: FC<{ name: string | null }> = ({ name }) =>
  name === null ? (
    <Avatar>
      <Avatar.Fallback>
        <ShieldAlert />
      </Avatar.Fallback>
    </Avatar>
  ) : (
    <UserAvatar name={name} />
  );
