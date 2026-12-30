import type { CreateSourceInput, SourceKind, SourcePreview } from "@risu/shared/source";
import type { FormEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { createSource, previewSource } from "@/api/sources";
import { useToastAction } from "@/hooks/useToastAction";
import { parseHttpUrl } from "@/utils/recipeUtils/normalizeSources";

const noErrors = { address: "", apiKey: "" };

/** `isLate`: the form was closed before the answer came */
export type OnSourceAdded = (key: string, isLate: boolean) => void;

/** An address is checked first and added with the second press */
export function useAddSource(onAdded: OnSourceAdded) {
  const { t } = useTranslation("sources");
  const { isPending, run } = useToastAction();
  const [kind, setKind] = useState<SourceKind>("themealdb");
  const [address, setAddress] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [errors, setErrors] = useState(noErrors);
  const [checked, setChecked] = useState<{ address: string; apiKey: string; preview: SourcePreview } | null>(null);
  const isClosedRef = useRef(false);
  useEffect(() => {
    isClosedRef.current = false;
    return () => {
      isClosedRef.current = true;
    };
  }, []);

  const values = { address: address.trim(), apiKey: apiKey.trim() };
  // Only what was shown can be added
  const preview = kind === "address" && checked?.address === values.address && checked.apiKey === values.apiKey ? checked.preview : null;

  const changeKind = (next: SourceKind) => {
    setKind(next);
    setApiKey("");
    setErrors(noErrors);
  };

  const add = (source: CreateSourceInput) =>
    run(
      async () => {
        const { key } = await createSource(source);
        onAdded(key, isClosedRef.current);
      },
      { success: t("add.added", { name: preview?.name ?? t("add.theMealDb") }), failure: t("add.failed") }
    );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = {
      address: kind === "address" && !parseHttpUrl(values.address) ? t("add.addressRequired") : "",
      apiKey: kind === "themealdb" && !values.apiKey ? t("add.keyRequired") : "",
    };
    setErrors(found);
    if (found.address || found.apiKey) return;
    if (kind === "themealdb") {
      await add({ kind, apiKey: values.apiKey });
    } else if (preview) {
      await add({ kind, ...values });
    } else {
      await run(async () => setChecked({ ...values, preview: await previewSource(values.address, values.apiKey) }), { failure: t("add.checkFailed") });
    }
  };

  return { kind, changeKind, address, setAddress, apiKey, setApiKey, errors, preview, isPending, submit };
}
