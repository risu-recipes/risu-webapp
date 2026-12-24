import type { FC } from "react";
import { Toast } from "@heroui/react";
import { ToastMessage } from "./toastMessage";

/** Where the messages of `toast()` show: at the top of the screen, the newest in front */
export const Toasts: FC = () => (
  <Toast.Provider placement="top">
    {({ toast }) => <ToastMessage toast={toast} />}
  </Toast.Provider>
);
