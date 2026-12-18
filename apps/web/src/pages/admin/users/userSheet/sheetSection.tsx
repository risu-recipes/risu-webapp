import type { LucideIcon } from "lucide-react";
import type { FC, PropsWithChildren } from "react";

interface SheetSectionProps {
  icon: LucideIcon;
  title: string;
  tone?: "default" | "danger";
}

/** A block of the user sheet: icon and title, then its controls. */
export const SheetSection: FC<PropsWithChildren<SheetSectionProps>> = ({ icon: Icon, title, tone = "default", children }) => (
  <section className={`flex flex-col gap-2.5 ${tone === "danger" ? "text-danger" : ""}`}>
    <h3 className="flex items-center gap-2 text-base font-semibold">
      <Icon className="size-4" aria-hidden />
      {title}
    </h3>
    <div className="text-foreground flex flex-col gap-2.5">{children}</div>
  </section>
);
