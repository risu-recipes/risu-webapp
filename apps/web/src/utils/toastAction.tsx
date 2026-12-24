import type { ButtonProps } from "@heroui/react";
import type { LucideIcon } from "lucide-react";

/** The button of a toast: an icon at its end, so the message stays one line high. Its name is for screen readers only, so the message and the icon have to say what it does. */
export function toastAction(Icon: LucideIcon, name: string, onPress: () => void): ButtonProps {
  return { "isIconOnly": true, "size": "sm", "variant": "ghost", "aria-label": name, "children": <Icon />, onPress };
}
