import type { LucideIcon } from "lucide-react";
import type { FC, PropsWithChildren } from "react";

interface UserSectionProps {
  icon: LucideIcon;
  title: string;
  tone?: "default" | "danger";
}

/** A block of the user page: icon and title in the section label style, then its controls. */
export const UserSection: FC<PropsWithChildren<UserSectionProps>> = ({ icon: Icon, title, tone = "default", children }) => (
  <section className="flex flex-col gap-2.5">
    <h3 className={`section-label flex items-center gap-2 ${tone === "danger" ? "text-danger" : ""}`}>
      <Icon className="size-4" aria-hidden />
      {title}
    </h3>
    <div className="flex flex-col gap-2.5">{children}</div>
  </section>
);
