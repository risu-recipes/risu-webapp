import type { FC } from "react";
import type { Change } from "@/utils/aiChat/recipeChanges";

export const ChangeLine: FC<{ change: Change }> = ({ change: { from, to } }) => (
  <p className="break-words whitespace-pre-line">
    {from && <del className="text-muted">{from}</del>}
    {from && to && <span aria-hidden> → </span>}
    {to && <ins className="font-semibold no-underline">{to}</ins>}
  </p>
);
