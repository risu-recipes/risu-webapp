import type { FC, PropsWithChildren, ReactNode } from "react";
import { Content } from "../layouts/content";
import { PageHeader } from "../pageHeader/pageHeader";

interface SubPageProps {
  title: string;
  /** The parent page, where the back button leads when the app was opened on this page; home by default */
  backTo?: string;
  /** Bar at the bottom with the page's main action */
  footer?: ReactNode;
}

/** A page below another (profile, users, ...): header with back button, narrow padded body, optional footer bar. */
export const SubPage: FC<PropsWithChildren<SubPageProps>> = ({ title, backTo, footer, children }) => {
  return (
    <div className="flex flex-1 flex-col">
      <PageHeader title={title} backTo={backTo} />
      <Content narrow className="gap-6">
        {children}
      </Content>
      {footer}
    </div>
  );
};
