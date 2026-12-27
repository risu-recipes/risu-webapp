import { z } from "zod";
import { picturePositionSchema } from "./image";
import { languageSchema, recipeFieldsSchema, recipeLimits } from "./recipe";
import { maxReportNoteLength, reportReasons } from "./report";

/** Server-to-server messages (docs/communities.md). Unknown fields are dropped: newer servers may add some. */

/** Goes up only when an older server could no longer read the answers */
export const peerProtocol = 1;

export const communityNameMaxLength = 60;
export const serverNameMaxLength = 100;
/** Every member asks every other one, so the number of members is limited */
export const maxCommunityMembers = 50;
export const communityInviteDays = 7;
/** At most this many recipes of one server are listed by the others */
export const maxPeerRecipes = 10_000;
export const maxPeerEntriesPerRequest = 200;
/** After this many missed admin handovers a server can no longer follow the list */
export const maxHandovers = 20;
/** Upper limit in seconds since 1970, far away but low enough that a higher number can still be read */
const maxRevision = 100_000_000_000;

/** Ed25519 public key, raw base64url (32 bytes) */
export const peerKeySchema = z.string().regex(/^[\w-]{43}$/);
const signatureSchema = z.string().regex(/^[\w-]{86}$/);
const idSchema = z.string().regex(/^[\w-]{1,64}$/);
const timeSchema = z.iso.datetime();

/** An origin: no path, user name or query */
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
    /** May change the list from now on */
    admin: peerKeySchema,
    members: z.array(peerMemberSchema).min(1).max(maxCommunityMembers),
  })
  .refine((list) => list.members.some((member) => member.key === list.admin), "The admin is not a member")
  .refine((list) => new Set(list.members.map((member) => member.key)).size === list.members.length, "A member is in the list twice");
export type MemberList = z.output<typeof memberListSchema>;

/** Exact signed text: reserializing could change a byte */
export const signedMemberListSchema = z.object({ list: z.string().max(100_000), signature: signatureSchema });
export type SignedMemberList = z.output<typeof signedMemberListSchema>;

export const peerAnswerSchema = z.object({ protocol: z.number().int() });

export const peerInfoSchema = z.object({
  key: peerKeySchema,
  name: z.string().max(serverNameMaxLength),
  /** New on each start: tells one server at two addresses from a data copy with the same key */
  run: z.string().max(64).optional(),
});

/** Link token, 32 random bytes */
export const inviteTokenSchema = z.string().regex(/^[\w-]{43}$/);

/** `POST /api/v1/peer/invite`: which community, before joining */
export const peerInviteRequestSchema = z.object({ token: inviteTokenSchema });
export const peerInviteSchema = z.object({ communityId: idSchema, name: z.string().max(communityNameMaxLength), admin: peerKeySchema, members: z.array(peerMemberSchema).max(maxCommunityMembers) });
export type PeerInvite = z.output<typeof peerInviteSchema>;

/** The new member's key is the request signer's */
export const peerJoinRequestSchema = z.object({ token: inviteTokenSchema, origin: peerOriginSchema, name: peerMemberSchema.shape.name });

/**
 * Oldest first: the lists that passed the admin role on, the current one, and last the one that passes the role
 * on now
 */
export const peerListsSchema = z.object({ lists: z.array(signedMemberListSchema).min(1).max(maxHandovers + 2) });

export const peerReportSchema = z.object({ recipeId: idSchema, reason: z.enum(reportReasons), note: z.string().trim().max(maxReportNoteLength).optional() });

export const peerEntriesRequestSchema = z.object({ ids: z.array(idSchema).max(maxPeerEntriesPerRequest) });
/** Parsed one by one so one bad entry hides no others */
export const peerEntriesSchema = z.object({ entries: z.array(z.unknown()).max(maxPeerEntriesPerRequest) });

/** Which recipes there are, and what tells an older entry from the current one */
export const peerOverviewSchema = z.object({
  /** Current name, may differ from joining */
  name: z.string().trim().min(1).max(serverNameMaxLength),
  recipes: z.array(z.object({ id: idSchema, version: z.string().min(1).max(64) })).max(maxPeerRecipes),
});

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
  // Not strict: unknown fields are dropped
  coverPosition: z.object(picturePositionSchema.shape),
  imageVersion: z.number().min(0),
  createdAt: timeSchema,
  /** Original on a member server, shown instead of this copy */
  copyOf: z.object({ key: peerKeySchema, recipeId: idSchema }).nullable(),
});
export type PeerRecipeEntry = z.output<typeof peerRecipeEntrySchema>;

const allUnique = (ids: string[]) => new Set(ids).size === ids.length;
const { amountsTo, ingredientCategories, stepCategories, note, sources } = recipeFieldsSchema.shape;

export const peerRecipeSchema = peerRecipeEntrySchema
  .omit({ version: true, ingredients: true, copyOf: true })
  .extend({ amountsTo, ingredientCategories, stepCategories, note, sources, stepPictureIds: z.array(idSchema).max(recipeLimits.groups * recipeLimits.stepsPerGroup), updatedAt: timeSchema })
  // Step pictures and step ingredients go by these ids
  .refine((recipe) => allUnique(recipe.stepCategories.flatMap((group) => group.steps.map((step) => step.id))), "Step ids must be unique")
  .refine((recipe) => allUnique(recipe.ingredientCategories.flatMap((group) => group.ingredients.map((ingredient) => ingredient.id))), "Ingredient ids must be unique");
export type PeerRecipe = z.output<typeof peerRecipeSchema>;
export const peerRecipeAnswerSchema = z.object({ recipe: peerRecipeSchema });
