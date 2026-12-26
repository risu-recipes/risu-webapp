import type { NutritionProfile } from "@risu/shared/nutrition/profile";
import type { FC, ReactNode } from "react";
import { Button } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";
import { LeaveDialog } from "@/components/dialogs/discardDialog/leaveDialog";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { Section } from "@/components/layouts/section/section";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { FormLoading } from "@/components/loading/formLoading";
import { NutritionSheet } from "@/components/recipe/nutritionSheet/nutritionSheet";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { useAuth } from "@/contexts/authContext";
import { useBack } from "@/hooks/useBack";
import { useFormGuard } from "@/hooks/useFormGuard";
import { useNutritionProfile } from "@/hooks/useNutritionProfile";
import { DailyNeedsForm, dailyNeedsFormId } from "./dailyNeedsForm";
import { ShowNutritionCard } from "./showNutritionCard";
import { useDailyNeedsForm } from "./useDailyNeedsForm";

interface LayoutProps {
  /** The save bar, for the daily needs */
  footer: ReactNode;
  /** The daily needs section's content */
  children: ReactNode;
}

/** The page around the daily needs: the switch on top, then the section and its save bar while nutrition is shown at all */
const NutritionLayout: FC<LayoutProps> = ({ footer, children }) => {
  const { t } = useTranslation("settings");
  const { user } = useAuth();
  const isShown = user?.showNutrition ?? true;
  return (
    <SubPage title={t("nutrition.title")} backTo="/settings" footer={isShown && footer}>
      <Section label={t("nutrition.onRecipes")}>
        <ShowNutritionCard />
      </Section>
      {isShown && (
        <Section label={t("nutrition.dailyNeeds")}>
          {children}
        </Section>
      )}
    </SubPage>
  );
};

const Footer: FC<{ isPending?: boolean; isDisabled?: boolean }> = ({ isPending, isDisabled }) => {
  const { t } = useTranslation(["settings", "common"]);
  const back = useBack("/settings");
  return (
    <ActionFooter>
      <Button variant="secondary" className="flex-1" onPress={back}>
        {t("common:actions.cancel")}
      </Button>
      <Button type="submit" form={dailyNeedsFormId} variant="primary" className="flex-1" isPending={isPending} isDisabled={isDisabled}>
        {t("nutrition.save")}
      </Button>
    </ActionFooter>
  );
};

/** The loaded page: the form, the explanation and removing the details */
const DailyNeedsPage: FC<{ profile: NutritionProfile | null; imperial: boolean }> = ({ profile, imperial }) => {
  const { t } = useTranslation("settings");
  const back = useBack("/settings");
  const form = useDailyNeedsForm(profile, imperial);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);
  const guard = useFormGuard(form.isDirty);
  const save = async () => {
    if (!(await form.save())) return;
    guard.allowLeaving();
    back();
  };

  return (
    <>
      <NutritionLayout footer={<Footer isPending={form.isPending} />}>
        <DailyNeedsForm form={form} imperial={imperial} onSubmit={save} onExplain={() => setIsSheetOpen(true)} />
        <p className="hint px-1 text-sm">{t("nutrition.dailyNeedsHint")}</p>
        {profile && (
          <Button variant="danger-soft" size="sm" className="self-start" onPress={() => setIsRemoveOpen(true)}>
            {t("nutrition.remove")}
          </Button>
        )}
        <NutritionSheet
          isOpen={isSheetOpen}
          onOpenChange={setIsSheetOpen}
          profile={form.live?.input ?? null}
          needs={form.live?.needs ?? null}
          imperial={imperial}
          isSignedIn
        />
        <ConfirmDialog
          isOpen={isRemoveOpen}
          onClose={() => setIsRemoveOpen(false)}
          title={t("nutrition.removeTitle")}
          confirmLabel={t("nutrition.removeConfirm")}
          isPending={form.isPending}
          onConfirm={async () => {
            if (await form.remove()) setIsRemoveOpen(false);
          }}
        >
          {t("nutrition.removeBody")}
        </ConfirmDialog>
      </NutritionLayout>
      {/* Outside of the layout, which leaves the form out while nutrition is off */}
      <LeaveDialog guard={guard} />
    </>
  );
};

/** `/settings/nutrition`: whether recipes show nutrition, and the optional daily needs they compare with. */
export const NutritionSettings: FC = () => {
  const { user } = useAuth();
  const { profile, isLoading, error, retry } = useNutritionProfile();
  if (!user) return null;
  if (isLoading || error !== undefined) {
    return (
      <NutritionLayout footer={<Footer isDisabled />}>
        {isLoading ? <FormLoading fields={4} /> : <SectionError onRetry={retry} />}
      </NutritionLayout>
    );
  }
  return <DailyNeedsPage key={profile?.updatedAt ?? "new"} profile={profile} imperial={user.units === "imperial"} />;
};
