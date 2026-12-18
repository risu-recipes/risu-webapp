import { avatarUrl, avatarUrlFor, isOwnAvatarUrl, recipeCoverUrl, stepPictureUrl } from "./image";

const recipe = { id: "r1", hasCover: true, stepPictureIds: ["s1"], imageVersion: 1234 };

describe("image urls", () => {
  it("builds versioned cover urls, null without a cover", () => {
    expect(recipeCoverUrl(recipe, "thumb")).toBe("/api/v1/images/recipes/r1/cover-thumb?v=1234");
    expect(recipeCoverUrl(recipe, "cover")).toBe("/api/v1/images/recipes/r1/cover?v=1234");
    expect(recipeCoverUrl({ ...recipe, hasCover: false }, "cover")).toBeNull();
  });

  it("builds step picture urls only for steps with a picture", () => {
    expect(stepPictureUrl(recipe, "s1")).toBe("/api/v1/images/recipes/r1/steps/s1?v=1234");
    expect(stepPictureUrl(recipe, "s2")).toBeNull();
  });

  it("builds and recognises avatar urls", () => {
    const url = avatarUrlFor("u1", 9);
    expect(url).toBe("/api/v1/images/avatars/u1?v=9");
    expect(isOwnAvatarUrl(url)).toBe(true);
    expect(isOwnAvatarUrl("https://sso.example/me.png")).toBe(false);
    expect(isOwnAvatarUrl(null)).toBe(false);
    expect(avatarUrl({ image: url })).toBe(url);
  });

  it("only takes the exact avatar url shape as an own avatar", () => {
    expect(isOwnAvatarUrl("/api/v1/images/avatars/0b5c-4e1f_x?v=1734451200000")).toBe(true);
    expect(isOwnAvatarUrl("/api/v1/images/avatars/../../recipes/r1/cover?v=1")).toBe(false);
    expect(isOwnAvatarUrl("/api/v1/images/avatars/u1")).toBe(false);
    expect(isOwnAvatarUrl("/api/v1/images/avatars/u1?v=1&x=2")).toBe(false);
    expect(isOwnAvatarUrl("https://evil.example/api/v1/images/avatars/u1?v=1")).toBe(false);
  });
});
