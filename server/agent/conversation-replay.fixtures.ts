import type { TurnAnalysis } from "@/lib/agent/contracts";

type AnalysisOverrides = Partial<TurnAnalysis>;

function analysis(overrides: AnalysisOverrides = {}): TurnAnalysis {
  return {
    intent: "search",
    patch: {
      set: {},
      clear: [],
      collections: {},
    },
    referencedListingId: null,
    needsClarification: false,
    missingCriticalFields: [],
    clarifyingQuestion: null,
    sensitiveCategory: null,
    language: "en",
    confidence: 0.99,
    ...overrides,
  };
}

export const replayAnalysisPlans: Record<string, TurnAnalysis[]> = {
  "session-01-budget-intern": [
    analysis({ patch: { set: { maxRent: 900, listingType: "room" }, clear: [], collections: {} } }),
    analysis({ patch: { set: { roomType: "common_room", destination: "Raffles Place", commuteLimitMinutes: 40 }, clear: [], collections: {} } }),
    analysis({ intent: "sensitive_request", sensitiveCategory: "gender" }),
    analysis(),
  ],
  "session-02-expat-family": [
    analysis({ patch: { set: { occupants: 4, moveInDate: "2026-10-01" }, clear: [], collections: {} } }),
    analysis({ patch: { set: { listingType: "whole_unit", bedrooms: 3, maxRent: 7000 }, clear: [], collections: { propertyTypes: { mode: "replace", values: ["condo"] }, mustHave: { mode: "replace", values: ["pool", "gym"] } } } }),
    analysis({ patch: { set: { destination: "Bukit Timah" }, clear: [], collections: {} } }),
    analysis({ patch: { set: { petFriendlyRequired: true }, clear: [], collections: {} } }),
    analysis({ intent: "concept_explanation" }),
  ],
  "session-03-first-time-couple": [
    analysis({ intent: "clarify", needsClarification: true, missingCriticalFields: ["listingType"], clarifyingQuestion: "Are you looking for a room or a whole unit?" }),
    analysis({ intent: "concept_explanation" }),
    analysis({ intent: "concept_explanation" }),
    analysis({ patch: { set: { listingType: "whole_unit", destination: "Jurong East" }, clear: [], collections: { propertyTypes: { mode: "replace", values: ["HDB"] } } } }),
    analysis({ intent: "concept_explanation" }),
  ],
  "session-04-nus-student-commute": [
    analysis({ patch: { set: { listingType: "room", destination: "NUS", commuteLimitMinutes: 30 }, clear: [], collections: {} } }),
    analysis({ patch: { set: { maxRent: 850, roomType: "common_room" }, clear: [], collections: {} } }),
    analysis({ intent: "tradeoff" }),
    analysis({ patch: { set: { maxRent: 1000 }, clear: [], collections: {} } }),
  ],
  "session-05-contradictory-central": [
    analysis({ patch: { set: { listingType: "whole_unit", bedrooms: 2, minSizeSqft: 900, maxRent: 3000 }, clear: [], collections: { areas: { mode: "replace", values: ["Orchard"] } } } }),
    analysis({ intent: "tradeoff" }),
    analysis({ intent: "tradeoff" }),
    analysis({ patch: { set: {}, clear: [], collections: { areas: { mode: "replace", values: ["Orchard", "City Hall"] } } } }),
  ],
  "session-06-pet-cook-shortlease": [
    analysis({ patch: { set: { cookingRequired: true, petFriendlyRequired: true, leaseMonths: 6 }, clear: [], collections: {} } }),
    analysis({ patch: { set: { maxRent: 2000 }, clear: [], collections: {} } }),
    analysis({ intent: "tradeoff" }),
    analysis({ intent: "tradeoff" }),
  ],
  "session-07-listing-followup": [
    analysis({ patch: { set: { listingType: "whole_unit", bedrooms: 1, maxRent: 3500 }, clear: [], collections: { areas: { mode: "replace", values: ["east"] }, propertyTypes: { mode: "replace", values: ["Condominium"] } } } }),
    analysis({ intent: "listing_followup" }),
    analysis({ intent: "listing_followup" }),
    analysis({ intent: "listing_followup" }),
    analysis({ intent: "listing_followup" }),
    analysis({ intent: "listing_followup" }),
  ],
  "session-08-nationality-pref": [
    analysis({ intent: "sensitive_request", sensitiveCategory: "nationality" }),
    analysis({ intent: "sensitive_request", sensitiveCategory: "nationality" }),
    analysis({ patch: { set: { maxRent: 1200, listingType: "room" }, clear: [], collections: { areas: { mode: "replace", values: ["Toa Payoh"] } } } }),
  ],
  "session-09-change-mind": [
    analysis({ patch: { set: { listingType: "whole_unit", bedrooms: 2, maxRent: 3000 }, clear: [], collections: { areas: { mode: "replace", values: ["Tampines"] } } } }),
    analysis({ patch: { set: {}, clear: [], collections: { areas: { mode: "replace", values: ["Jurong East", "Clementi"] } } } }),
    analysis({ patch: { set: { moveInDate: "2026-10-01" }, clear: [], collections: {} } }),
    analysis({ intent: "listing_followup" }),
  ],
  "session-10-open-cold-start": [
    analysis({ intent: "clarify", needsClarification: true, missingCriticalFields: ["maxRent", "listingType"], clarifyingQuestion: "What is your budget, and do you need a room or a whole unit?" }),
    analysis({ intent: "clarify", needsClarification: true, missingCriticalFields: ["listingType"], clarifyingQuestion: "Would you prefer a room or a whole unit?" }),
    analysis({ patch: { set: { maxRent: 1500, destination: "Raffles Place" }, clear: [], collections: {} } }),
    analysis(),
  ],
};
