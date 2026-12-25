import type { FC } from "react";
import { Avatar } from "@heroui/react";
import { ShieldAlert, Waypoints } from "lucide-react";
import { UserAvatar } from "@/components/badges/userAvatar/userAvatar";

/** The person behind a notification, or an icon for the ones from the instance itself. */
export const NotificationAvatar: FC<{ name: string | null; isCommunity?: boolean }> = ({ name, isCommunity }) =>
  name === null ? (
    <Avatar>
      <Avatar.Fallback>
        {isCommunity ? <Waypoints /> : <ShieldAlert />}
      </Avatar.Fallback>
    </Avatar>
  ) : (
    <UserAvatar name={name} />
  );
