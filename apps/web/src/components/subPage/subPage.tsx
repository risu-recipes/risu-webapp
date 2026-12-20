import type { FC, PropsWithChildren, ReactNode } from "react";
import { Content } from "../layouts/content";
import { PageHeader } from "../pageHeader/pageHeader";

interface SubPageProps {
  title: string;
  /** The parent page, where the back button leads when the app was opened on this page; home by default */
  backTo?: string;
  /** One grey paragraph under the top bar saying what the page is for */
  intro?: ReactNode;
  /** Bar at the bottom with the page's main action */
  footer?: ReactNode;
}

/**
 * A page below another (profile, users, ...): header with back button, narrow padded body, optional footer bar.
 * On desktop the header and the footer bar sit in the same centred column as the body.
 */
export const SubPage: FC<PropsWithChildren<SubPageProps>> = ({ title, backTo, intro, footer, children }) => {
  return (
    <div className="sub-page flex flex-1 flex-col">
      <div className="mx-auto w-full md:max-w-2xl">
        <PageHeader title={title} backTo={backTo} />
      </div>
      <Content narrow className="gap-6">
        {intro && <p className="hint px-1">{intro}</p>}
        {children}
      </Content>
      {footer}
    </div>
  );
};
