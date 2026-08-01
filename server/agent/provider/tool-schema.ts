export const ANALYZE_TURN_TOOL_NAME = "analyze_rental_turn";

const nullableString = {
  anyOf: [
    { type: "string" },
    { type: "null" },
  ],
};

const scalarProperties = {
  maxRent: { type: "integer", minimum: 100, maximum: 100000 },
  budgetFlexible: { type: "boolean" },
  leaseMode: { type: "string", enum: ["up_to", "exact"] },
  furnishingRequired: { type: "string", enum: ["fully", "partial", "unfurnished"] },
  airconRequired: { type: "boolean" },
  destination: { type: "string", minLength: 1, maxLength: 120 },
  commuteLimitMinutes: { type: "integer", minimum: 5, maximum: 180 },
  listingType: { type: "string", enum: ["room", "whole_unit"] },
  roomType: { type: "string", enum: ["master_room", "common_room"] },
  bedrooms: { type: "integer", minimum: 0, maximum: 10 },
  minSizeSqft: { type: "integer", minimum: 50, maximum: 30000 },
  occupants: { type: "integer", minimum: 1, maximum: 20 },
  moveInDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
  leaseMonths: { type: "integer", minimum: 1, maximum: 60 },
  cookingRequired: { type: "boolean" },
  petFriendlyRequired: { type: "boolean" },
  utilitiesRequired: { type: "boolean" },
};

const collectionOperation = {
  type: "object",
  additionalProperties: false,
  properties: {
    mode: { type: "string", enum: ["replace", "append", "remove"] },
    values: {
      type: "array",
      maxItems: 15,
      items: { type: "string", minLength: 1, maxLength: 120 },
    },
  },
  required: ["mode", "values"],
};

export const analyzeTurnTool = {
  type: "function",
  function: {
    name: ANALYZE_TURN_TOOL_NAME,
    description:
      "Analyze one rental conversation turn. Extract only explicit user changes and never invent listing facts.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        intent: {
          type: "string",
          enum: [
            "search",
            "clarify",
            "listing_followup",
            "concept_explanation",
            "tradeoff",
            "sensitive_request",
            "reset",
          ],
        },
        patch: {
          type: "object",
          additionalProperties: false,
          properties: {
            set: {
              type: "object",
              additionalProperties: false,
              properties: scalarProperties,
            },
            clear: {
              type: "array",
              maxItems: 15,
              items: {
                type: "string",
                enum: [
                  ...Object.keys(scalarProperties),
                  "areas",
                  "propertyTypes",
                  "mustHave",
                  "niceToHave",
                ],
              },
            },
            collections: {
              type: "object",
              additionalProperties: false,
              properties: {
                areas: collectionOperation,
                propertyTypes: collectionOperation,
                mustHave: collectionOperation,
                niceToHave: collectionOperation,
              },
            },
          },
          required: ["set", "clear", "collections"],
        },
        referencedListingId: nullableString,
        needsClarification: { type: "boolean" },
        missingCriticalFields: {
          type: "array",
          maxItems: 8,
          items: { type: "string", minLength: 1, maxLength: 120 },
        },
        clarifyingQuestion: nullableString,
        sensitiveCategory: {
          anyOf: [
            {
              type: "string",
              enum: ["nationality", "race_or_ethnicity", "gender", "other"],
            },
            { type: "null" },
          ],
        },
        language: {
          type: "string",
          enum: ["en", "zh", "mixed"],
        },
        confidence: {
          type: "number",
          minimum: 0,
          maximum: 1,
        },
      },
      required: [
        "intent",
        "patch",
        "referencedListingId",
        "needsClarification",
        "missingCriticalFields",
        "clarifyingQuestion",
        "sensitiveCategory",
        "language",
        "confidence",
      ],
    },
  },
} as const;
