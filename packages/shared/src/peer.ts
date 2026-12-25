import { z } from "zod";
import { picturePositionSchema } from "./image";
import { languageSchema, recipeFieldsSchema, recipeLimits } from "./recipe";
import { maxReportNoteLength, reportReasons } from "./report";

/**
 * What servers of a community tell each other (docs/communities.md). Every schema here reads what another server sent, so
 * it drops fields it does not know instead of refusing them: a newer server may add some.
 */

/** Goes up only when an older server could no longer read the answers */
export const peerProtocol = 1;

export const communityNameMaxLength = 60;
export const serverNameMaxLength = 100;
/** Every member asks every other one, so a community stays a group of people who know each other */
export const maxCommunityMembers = 50;
export const communityInviteDays = 7;
/** Recipes of one server that the others list */
export const maxPeerRecipes = 10_000;
export const maxPeerEntriesPerRequest = 200;
/** How often the admin role can pass on before a server that missed all of it can no longer follow */
export const maxHandovers = 20;
/** Of a member list, in seconds since 1970. Far away, but there is always a higher number that can still be read */
const maxRevision = 100_000_000_000;

/** An Ed25519 public key, raw and base64url: 32 bytes */
export const peerKeySchema = z.string().regex(/^[\w-]{43}$/);
const signatureSchema = z.string().regex(/^[\w-]{86}$/);
const idSchema = z.string().regex(/^[\w-]{1,64}$/);
const timeSchema = z.iso.datetime();

/** The address of a server: an origin, so no path, no user name and no query */
export const peerOriginSchema = z.string().max(300).refine((value) => {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && url.origin === value;
  } catch {
    return false;
  }
}, "Not the address of a server");

export const peerMemberSchema = z.object({
  key: peerKeySchema,
  origin: peerOriginSchema,
  name: z.string().trim().min(1).max(serverNameMaxLength),
  joinedAt: timeSchema,
});
export type PeerMember = z.output<typeof peerMemberSchema>;

export const memberListSchema = z
  .object({
    communityId: idSchema,
    name: z.string().trim().min(1).max(communityNameMaxLength),
    /** Only a higher one replaces the list a server has */
    revision: z.number().int().min(1).max(maxRevision),
    /** The key of the member who may change the list from now on */
    admin: peerKeySchema,
    members: z.array(peerMemberSchema).min(1).max(maxCommunityMembers),
  })
  .refine((list) => list.members.some((member) => member.key === list.admin), "The admin is not a member")
  .refine((list) => new Set(list.members.map((member) => member.key)).size === list.members.length, "A member is in the list twice");
export type MemberList = z.output<typeof memberListSchema>;

/** The list travels as the exact text that was signed: writing the JSON again could change a byte */
export const signedMemberListSchema = z.object({ list: z.string().max(100_000), signature: signatureSchema });
export type SignedMemberList = z.output<typeof signedMemberListSchema>;

/** In every answer, beside what the schemas below read */
export const peerAnswerSchema = z.object({ protocol: z.number().int() });

/** `GET /api/v1/peer`: who answers at this address */
export const peerInfoSchema = z.object({
  key: peerKeySchema,
  name: z.string().max(serverNameMaxLength),
  /** Another one every time the server starts: tells a server at two addresses from a copy of its data with the same key */
  run: z.string().max(64).optional(),
});

/** What an invite is worth: the token of its link, 32 random bytes */
export const inviteTokenSchema = z.string().regex(/^[\w-]{43}$/);

/** `POST /api/v1/peer/invite`: which community the invite is for, before joining it */
export const peerInviteRequestSchema = z.object({ token: inviteTokenSchema });
export const peerInviteSchema = z.object({ communityId: idSchema, name: z.string().max(communityNameMaxLength), admin: peerKeySchema, members: z.array(peerMemberSchema).max(maxCommunityMembers) });
export type PeerInvite = z.output<typeof peerInviteSchema>;

/** `POST /api/v1/peer/join`. The key of the new member is the one that signed the request */
export const peerJoinRequestSchema = z.object({ token: inviteTokenSchema, origin: peerOriginSchema, name: peerMemberSchema.shape.name });

/** The signed lists a server has, oldest first: those that passed the admin role on, then the current one, and at the end the one that passes the role on now */
export const peerListsSchema = z.object({ lists: z.array(signedMemberListSchema).min(1).max(maxHandovers + 2) });

/** `POST /api/v1/peer/reports` */
export const peerReportSchema = z.object({ recipeId: idSchema, reason: z.enum(reportReasons), note: z.string().trim().max(maxReportNoteLength).optional() });

/** `POST /api/v1/peer/recipes/entries` */
export const peerEntriesRequestSchema = z.object({ ids: z.array(idSchema).max(maxPeerEntriesPerRequest) });
/** The entries one by one: a single one this server cannot read must not hide all the others */
export const peerEntriesSchema = z.object({ entries: z.array(z.unknown()).max(maxPeerEntriesPerRequest) });

/** The overview: which recipes there are, and what tells an older entry from the current one */
export const peerOverviewSchema = z.object({
  /** What the server is called now, which may have changed since it joined */
  name: z.string().trim().min(1).max(serverNameMaxLength),
  recipes: z.array(z.object({ id: idSchema, version: z.string().min(1).max(64) })).max(maxPeerRecipes),
});

/** A recipe as the lists of other servers show it */
export const peerRecipeEntrySchema = z.object({
  id: idSchema,
  version: z.string().min(1).max(64),
  title: z.string().min(1).max(recipeLimits.title),
  description: z.string().max(recipeLimits.description),
  language: languageSchema,
  difficulty: recipeFieldsSchema.shape.difficulty,
  prepTime: z.number().int().min(0),
  cookingTime: z.number().int().min(0),
  ownerName: z.string().max(200),
  categories: z.array(z.string().max(100)).max(recipeLimits.categories),
  /** For the search */
  ingredients: z.array(z.string().max(recipeLimits.ingredientName)).max(recipeLimits.groups * recipeLimits.ingredientsPerGroup),
  stars: z.object({ average: z.number().min(1).max(5).nullable(), count: z.number().int().min(0) }),
  hasCover: z.boolean(),
  // Not the strict schema of our own requests: fields a newer server adds are dropped
  coverPosition: z.object(picturePositionSchema.shape),
  imageVersion: z.number().min(0),
  createdAt: timeSchema,
  /** The recipe a public copy was made from, when that is a recipe of a member; its original is shown instead */
  copyOf: z.object({ key: peerKeySchema, recipeId: idSchema }).nullable(),
});
export type PeerRecipeEntry = z.output<typeof peerRecipeEntrySchema>;

const allUnique = (ids: string[]) => new Set(ids).size === ids.length;
const { amountsTo, ingredientCategories, stepCategories, note, sources } = recipeFieldsSchema.shape;

/** `GET /api/v1/peer/recipes/:id`: the whole recipe, for its page */
export const peerRecipeSchema = peerRecipeEntrySchema
  .omit({ version: true, ingredients: true, copyOf: true })
  .extend({ amountsTo, ingredientCategories, stepCategories, note, sources, stepPictureIds: z.array(idSchema).max(recipeLimits.groups * recipeLimits.stepsPerGroup), updatedAt: timeSchema })
  // The same rules as for our own: a step picture and the ingredients of a step are found by these ids
  .refine((recipe) => allUnique(recipe.stepCategories.flatMap((group) => group.steps.map((step) => step.id))), "Step ids must be unique")
  .refine((recipe) => allUnique(recipe.ingredientCategories.flatMap((group) => group.ingredients.map((ingredient) => ingredient.id))), "Ingredient ids must be unique");
export type PeerRecipe = z.output<typeof peerRecipeSchema>;
export const peerRecipeAnswerSchema = z.object({ recipe: peerRecipeSchema });
