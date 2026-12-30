import type { SharedRecipe } from "@risu/shared/share";
import type { Recipe } from "@/models/recipe";
import { isApiRequestError } from "@/api/client";

/** A shared recipe has no id, labels, ratings or saves: neutral values. Pictures are kept apart */
export function sharedToRecipe(shared: SharedRecipe): Recipe {
  const { owner, coverUrl: _coverUrl, coverThumbUrl: _coverThumbUrl, stepPictureUrls: _stepPictureUrls, ...fields } = shared;
  return {
    ...fields,
    id: "",
    owner: { id: "", username: "", displayName: owner.displayName },
    visibility: "private",
    categoryIds: [],
    categories: [],
    rating: null,
    hasCover: false,
    stepPictureIds: [],
    imageVersion: 0,
    labelIds: [],
    lastCookedAt: null,
    saved: false,
    basedOn: null,
    myCopyId: null,
    unsuitable: [],
    community: { average: null, count: 0, mine: null },
  };
}

/** `gone` for a link that does not work (the server says the same for every reason), `failed` for anything else */
export function sharedErrorOf(error: unknown): "gone" | "failed" {
  return isApiRequestError(error) && error.status === 404 ? "gone" : "failed";
}
