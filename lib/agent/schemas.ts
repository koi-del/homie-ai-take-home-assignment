import { z } from "zod";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期必须使用 YYYY-MM-DD 格式");
const shortTextSchema = z.string().trim().min(1).max(120);

export const agentIntentSchema = z.enum([
  "search",
  "clarify",
  "listing_followup",
  "concept_explanation",
  "tradeoff",
  "sensitive_request",
  "reset",
]);

export const listingTypeSchema = z.enum(["room", "whole_unit"]);
export const roomTypeSchema = z.enum(["master_room", "common_room"]);

export const conversationStateSchema = z
  .object({
    revision: z.number().int().nonnegative().default(0),
    maxRent: z.number().int().min(100).max(100_000).optional(),
    budgetFlexible: z.boolean().optional(),
    leaseMode: z.enum(["up_to", "exact"]).optional(),
    furnishingRequired: z.enum(["fully", "partial", "unfurnished"]).optional(),
    airconRequired: z.boolean().optional(),
    areas: z.array(shortTextSchema).max(10).default([]),
    destination: shortTextSchema.optional(),
    commuteLimitMinutes: z.number().int().min(5).max(180).optional(),
    listingType: listingTypeSchema.optional(),
    roomType: roomTypeSchema.optional(),
    propertyTypes: z.array(shortTextSchema).max(8).default([]),
    bedrooms: z.number().int().min(0).max(10).optional(),
    minSizeSqft: z.number().int().min(50).max(30_000).optional(),
    occupants: z.number().int().min(1).max(20).optional(),
    moveInDate: dateSchema.optional(),
    leaseMonths: z.number().int().min(1).max(60).optional(),
    cookingRequired: z.boolean().optional(),
    petFriendlyRequired: z.boolean().optional(),
    utilitiesRequired: z.boolean().optional(),
    mustHave: z.array(shortTextSchema).max(15).default([]),
    niceToHave: z.array(shortTextSchema).max(15).default([]),
    lastRecommendedListingIds: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    selectedListingId: z.string().trim().min(1).max(40).optional(),
  })
  .strict();

export const mutableScalarFieldSchema = z.enum([
  "maxRent",
  "budgetFlexible",
  "leaseMode",
  "furnishingRequired",
  "airconRequired",
  "destination",
  "commuteLimitMinutes",
  "listingType",
  "roomType",
  "bedrooms",
  "minSizeSqft",
  "occupants",
  "moveInDate",
  "leaseMonths",
  "cookingRequired",
  "petFriendlyRequired",
  "utilitiesRequired",
]);

export const clearableFieldSchema = z.enum([
  "maxRent",
  "budgetFlexible",
  "leaseMode",
  "furnishingRequired",
  "airconRequired",
  "areas",
  "destination",
  "commuteLimitMinutes",
  "listingType",
  "roomType",
  "propertyTypes",
  "bedrooms",
  "minSizeSqft",
  "occupants",
  "moveInDate",
  "leaseMonths",
  "cookingRequired",
  "petFriendlyRequired",
  "utilitiesRequired",
  "mustHave",
  "niceToHave",
]);

const scalarUpdatesSchema = z
  .object({
    maxRent: z.number().int().min(100).max(100_000).optional(),
    budgetFlexible: z.boolean().optional(),
    leaseMode: z.enum(["up_to", "exact"]).optional(),
    furnishingRequired: z.enum(["fully", "partial", "unfurnished"]).optional(),
    airconRequired: z.boolean().optional(),
    destination: shortTextSchema.optional(),
    commuteLimitMinutes: z.number().int().min(5).max(180).optional(),
    listingType: listingTypeSchema.optional(),
    roomType: roomTypeSchema.optional(),
    bedrooms: z.number().int().min(0).max(10).optional(),
    minSizeSqft: z.number().int().min(50).max(30_000).optional(),
    occupants: z.number().int().min(1).max(20).optional(),
    moveInDate: dateSchema.optional(),
    leaseMonths: z.number().int().min(1).max(60).optional(),
    cookingRequired: z.boolean().optional(),
    petFriendlyRequired: z.boolean().optional(),
    utilitiesRequired: z.boolean().optional(),
  })
  .strict();

const collectionUpdateSchema = z
  .object({
    mode: z.enum(["replace", "append", "remove"]),
    values: z.array(shortTextSchema).max(15),
  })
  .strict();

export const statePatchSchema = z
  .object({
    set: scalarUpdatesSchema.default({}),
    clear: z.array(clearableFieldSchema).max(15).default([]),
    collections: z
      .object({
        areas: collectionUpdateSchema.optional(),
        propertyTypes: collectionUpdateSchema.optional(),
        mustHave: collectionUpdateSchema.optional(),
        niceToHave: collectionUpdateSchema.optional(),
      })
      .strict()
      .default({}),
  })
  .strict();

export const turnAnalysisSchema = z
  .object({
    intent: agentIntentSchema,
    patch: statePatchSchema.default({
      set: {},
      clear: [],
      collections: {},
    }),
    referencedListingId: z.string().trim().min(1).max(40).nullable().default(null),
    needsClarification: z.boolean().default(false),
    missingCriticalFields: z.array(shortTextSchema).max(8).default([]),
    clarifyingQuestion: z.string().trim().min(1).max(500).nullable().default(null),
    sensitiveCategory: z
      .enum(["nationality", "race_or_ethnicity", "gender", "other"])
      .nullable()
      .default(null),
    language: z.enum(["en", "zh", "mixed"]).default("en"),
    confidence: z.number().min(0).max(1),
  })
  .strict();

export const chatMessageSchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(4_000),
  })
  .strict();

export const chatRequestSchema = z
  .object({
    message: z.string().trim().min(1).max(4_000),
    history: z.array(chatMessageSchema).max(12).default([]),
    state: conversationStateSchema.optional(),
  })
  .strict();
