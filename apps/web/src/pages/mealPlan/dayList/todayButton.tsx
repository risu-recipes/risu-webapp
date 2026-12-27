import type { FC } from "react";
import { Button } from "@heroui/react";
import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

interface TodayButtonProps {
  todayCard: HTMLElement | null;
}

/** Floats above the days once today's card is out of sight, and leads back up to it. */
export const TodayButton: FC<TodayButtonProps> = ({ todayCard }) => {
  const { t } = useTranslation("mealPlan");
  const [isAway, setIsAway] = useState(false);

  useEffect(() => {
    if (!todayCard || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => setIsAway(!entries[entries.length - 1].isIntersecting));
    observer.observe(todayCard);
    return () => observer.disconnect();
  }, [todayCard]);

  const goToToday = () => {
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    // The button goes away at the top, and would take the focus with it
    todayCard?.focus({ preventScroll: true });
  };

  if (!isAway) return null;
  return (
    <Button variant="secondary" className="plan-to-today" onPress={goToToday}>
      <ArrowUp />
      {t("days.today")}
    </Button>
  );
};
