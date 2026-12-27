import type { FC } from "react";
import { Toast } from "@heroui/react";
import { ToastMessage } from "./toastMessage";

export const Toasts: FC = () => (
  <Toast.Provider placement="top">
    {({ toast }) => <ToastMessage toast={toast} />}
  </Toast.Provider>
);
