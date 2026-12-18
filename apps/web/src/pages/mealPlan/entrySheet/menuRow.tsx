import type { FC, ReactNode } from "react";
import { Button } from "@heroui/react";
import { ChevronRight } from "lucide-react";

interface MenuRowProps {
  icon: ReactNode;
  title: string;
  description?: string;
  isDanger?: boolean;
  onPress: () => void;
}

/** A row of the entry menu: icon, what it does, a line of explanation. */
export const MenuRow: FC<MenuRowProps> = ({ icon, title, description, isDanger, onPress }) => (
  <Button fullWidth variant="ghost" className={`menu-row ${isDanger ? "menu-row--danger" : ""}`} onPress={onPress}>
    {icon}
    <span className="min-w-0 flex-1 text-start">
      <span className="row-title block">{title}</span>
      {description && <span className="hint block">{description}</span>}
    </span>
    {!isDanger && <ChevronRight aria-hidden />}
  </Button>
);
