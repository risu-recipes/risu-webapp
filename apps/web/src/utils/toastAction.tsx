import type { ButtonProps } from "@heroui/react";
import type { LucideIcon } from "lucide-react";

/** The name is for screen readers only, so message and icon must say what it does */
export function toastAction(Icon: LucideIcon, name: string, onPress: () => void): ButtonProps {
  return { "isIconOnly": true, "size": "sm", "variant": "ghost", "aria-label": name, "children": <Icon />, onPress };
}
