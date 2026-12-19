import type { FC, ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { getSwipeAction } from "../swipe";

interface CookSwipeProps {
  /** Which page is shown: a step's index, or one past the last step for the finished page. */
  position: number;
  /** 1 when moving to a later page, -1 when moving to an earlier one. */
  direction: 1 | -1;
  canGoNext: boolean;
  canGoPrevious: boolean;
  onNext: () => void;
  onPrevious: () => void;
  children: ReactNode;
}

const variants = {
  enter: (direction: number) => ({ x: `${direction * 60}%`, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: `${direction * -60}%`, opacity: 0 }),
};

const reducedVariants = { enter: {}, center: {}, exit: {} };

/**
 * The area between the progress bar and the buttons. A step and the finished
 * page both live in it: it can be dragged sideways to change pages, and scrolls
 * when the page is long.
 */
export const CookSwipe: FC<CookSwipeProps> = ({
  position,
  direction,
  canGoNext,
  canGoPrevious,
  onNext,
  onPrevious,
  children,
}) => {
  const reduceMotion = useReducedMotion();

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden">
      <AnimatePresence mode="popLayout" custom={direction} initial={false}>
        <motion.div
          key={position}
          custom={direction}
          variants={reduceMotion ? reducedVariants : variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ type: "spring", stiffness: 380, damping: 36 }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.6}
          onDragEnd={(_, { offset, velocity }) => {
            const action = getSwipeAction({
              offset: offset.x,
              velocity: velocity.x,
              canGoNext,
              canGoPrevious,
            });
            if (action === "next") onNext();
            else if (action === "previous") onPrevious();
          }}
          className="h-full touch-pan-y overflow-y-auto"
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
