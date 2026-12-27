import type { ComponentProps, FC } from "react";
import { Button } from "@heroui/react";
import { useState } from "react";

interface AsyncButtonProps extends Omit<ComponentProps<typeof Button>, "onPress" | "isPending"> {
  onPress: () => Promise<unknown>;
}

/** Spinner on the pressed button only; others sharing the state (isDisabled={isPending}) are just disabled */
export const AsyncButton: FC<AsyncButtonProps> = ({ onPress, isDisabled, ...rest }) => {
  const [isRunning, setIsRunning] = useState(false);
  const press = async () => {
    setIsRunning(true);
    try {
      await onPress();
    } finally {
      setIsRunning(false);
    }
  };
  return <Button {...rest} isPending={isRunning} isDisabled={isDisabled && !isRunning} onPress={() => void press()} />;
};
