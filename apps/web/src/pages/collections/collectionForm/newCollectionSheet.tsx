import type { FC, FormEvent } from "react";
import { Button, Form } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { createCollection } from "@/api/collections";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { useToastAction } from "@/hooks/useToastAction";
import { CollectionFields } from "./collectionFields";

const FORM_ID = "collection-form";

/** Creates a private collection and opens it. */
export const NewCollectionSheet: FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t } = useTranslation("community");
  const navigate = useNavigate();
  const { isPending, run } = useToastAction();
  const [values, setValues] = useState({ name: "", description: "" });

  const create = async (event: FormEvent) => {
    event.preventDefault();
    let id = "";
    const input = { name: values.name.trim(), description: values.description.trim() };
    if (await run(async () => void (id = (await createCollection(input)).id), { failure: t("collection.failed") })) {
      navigate(`/collections/${id}`);
      onClose();
    }
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t("newSheet.title")}>
      <ResponsiveDialog.Body>
        <Form id={FORM_ID} className="flex flex-col gap-4" onSubmit={(event) => void create(event)}>
          <CollectionFields {...values} autoFocus onChange={(changes) => setValues((current) => ({ ...current, ...changes }))} />
        </Form>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={onClose} />
        <Button type="submit" form={FORM_ID} variant="primary" isPending={isPending}>{t("newSheet.create")}</Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
