import { z } from "zod";
import {
  agentIntentSchema,
  chatMessageSchema,
  chatRequestSchema,
  clearableFieldSchema,
  conversationStateSchema,
  mutableScalarFieldSchema,
  statePatchSchema,
  turnAnalysisSchema,
} from "./schemas";
import type {
  ListingFitTier,
  MatchCriterion,
} from "@/lib/listings/types";

export type AgentIntent = z.infer<typeof agentIntentSchema>;
export type ChatMessage = z.infer<typeof chatMessageSchema>;
export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type ConversationState = z.infer<typeof conversationStateSchema>;
export type MutableScalarField = z.infer<typeof mutableScalarFieldSchema>;
export type ClearableField = z.infer<typeof clearableFieldSchema>;
export type StatePatch = z.infer<typeof statePatchSchema>;
export type TurnAnalysis = z.infer<typeof turnAnalysisSchema>;

export type StateChange = {
  field: string;
  operation: "set" | "clear" | "replace" | "append" | "remove" | "derived";
  previous: unknown;
  current: unknown;
};

export type StateMergeResult = {
  state: ConversationState;
  changes: StateChange[];
};

export type AgentTurnMode =
  | "clarification"
  | "recommendations"
  | "listing_followup"
  | "explanation"
  | "tradeoff"
  | "sensitive"
  | "reset";

export type ListingRecommendation = {
  id: string;
  title: string;
  propertyType: string;
  listingType: "room" | "whole_unit";
  roomType: "master_room" | "common_room" | null;
  bedrooms: number;
  bathrooms: number;
  sizeSqft: number | null;
  area: string;
  monthlyRentSgd: number;
  depositMonths: number | null;
  leaseMinMonths: number;
  availableFrom: string;
  furnishing: string;
  aircon: boolean;
  amenities: string[];
  utilitiesIncluded: boolean;
  cookingAllowed: boolean;
  petFriendly: boolean;
  directOwner: boolean;
  agentFee: string;
  nearestMrt: {
    station: string;
    line: string;
    walkMinutes: number;
  } | null;
  matchScore: number;
  matchReasons: string[];
  caveats: string[];
  fitTier: ListingFitTier;
  dataConfidence: number;
  criteria: MatchCriterion[];
  /** True when shown for a comparison path but not an exact active-brief match. */
  comparisonOnly?: boolean;
  comparisonNote?: string;
};

export type RelaxationOption = {
  field: string;
  label: string;
  availableCount: number;
  addedCount: number;
  cost: "low" | "medium" | "high";
  explanation: string;
  /** A small, deterministic preview of the homes unlocked by this one change. */
  recommendations: ListingRecommendation[];
};

export type AgentTurnResult = {
  requestId: string;
  mode: AgentTurnMode;
  assistantMessage: string;
  state: ConversationState;
  stateChanges: StateChange[];
  recommendations: ListingRecommendation[];
  tradeoffRecommendations: ListingRecommendation[];
  relaxationOptions: RelaxationOption[];
  analysis: {
    intent: AgentIntent;
    confidence: number;
  };
  degraded: boolean;
};
