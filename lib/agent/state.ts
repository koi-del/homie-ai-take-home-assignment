import {
  ClearableField,
  ConversationState,
  MutableScalarField,
  StateChange,
  StateMergeResult,
  StatePatch,
} from "./contracts";
import { conversationStateSchema, statePatchSchema } from "./schemas";

const scalarFields: MutableScalarField[] = [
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
];

type CollectionField = "areas" | "propertyTypes" | "mustHave" | "niceToHave";
const collectionFields = new Set<CollectionField>([
  "areas",
  "propertyTypes",
  "mustHave",
  "niceToHave",
]);

function normalizedKey(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function uniqueValues(values: string[]): string[] {
  const seen = new Set<string>();
  return values.flatMap((value) => {
    const display = value.trim();
    const key = normalizedKey(display);
    if (!display || seen.has(key)) return [];
    seen.add(key);
    return [display];
  });
}

function applyCollectionUpdate(
  current: string[],
  update: NonNullable<StatePatch["collections"][CollectionField]>,
): string[] {
  const incoming = uniqueValues(update.values);

  if (update.mode === "replace") return incoming;
  if (update.mode === "append") return uniqueValues([...current, ...incoming]);

  const removedKeys = new Set(incoming.map(normalizedKey));
  return current.filter((value) => !removedKeys.has(normalizedKey(value)));
}

function valuesEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function setScalar(
  state: ConversationState,
  field: MutableScalarField,
  value: unknown,
): void {
  Object.assign(state, { [field]: value });
}

function clearScalar(state: ConversationState, field: MutableScalarField): void {
  delete (state as Partial<Record<MutableScalarField, unknown>>)[field];
}

export function createInitialConversationState(): ConversationState {
  return conversationStateSchema.parse({});
}

export function mergeConversationState(
  currentInput: ConversationState,
  patchInput: StatePatch,
): StateMergeResult {
  const current = conversationStateSchema.parse(currentInput);
  const patch = statePatchSchema.parse(patchInput);
  const next: ConversationState = structuredClone(current);
  const changes: StateChange[] = [];

  for (const field of patch.clear) {
    if (collectionFields.has(field as CollectionField)) {
      const collection = field as CollectionField;
      const previous = next[collection];
      if (!previous.length) continue;
      next[collection] = [];
      changes.push({ field, operation: "clear", previous, current: [] });
      continue;
    }

    const scalar = field as Exclude<ClearableField, CollectionField>;
    const previous = next[scalar];
    if (previous === undefined) continue;
    clearScalar(next, scalar);
    changes.push({ field, operation: "clear", previous, current: undefined });
  }

  for (const field of scalarFields) {
    const value = patch.set[field];
    if (value === undefined || valuesEqual(next[field], value)) continue;
    const previous = next[field];
    setScalar(next, field, value);
    changes.push({ field, operation: "set", previous, current: value });
  }

  for (const field of ["areas", "propertyTypes", "mustHave", "niceToHave"] as CollectionField[]) {
    const update = patch.collections[field];
    if (!update) continue;
    const previous = next[field];
    const updated = applyCollectionUpdate(previous, update);
    if (valuesEqual(previous, updated)) continue;
    next[field] = updated;
    changes.push({
      field,
      operation: update.mode,
      previous,
      current: updated,
    });
  }

  if (patch.set.listingType === "whole_unit" && next.roomType) {
    const previous = next.roomType;
    delete next.roomType;
    changes.push({
      field: "roomType",
      operation: "derived",
      previous,
      current: undefined,
    });
  } else if (next.roomType && next.listingType !== "room") {
    const previous = next.listingType;
    next.listingType = "room";
    changes.push({
      field: "listingType",
      operation: "derived",
      previous,
      current: "room",
    });
  }

  const searchStateChanged = changes.some(
    (change) => change.field !== "mustHave" && change.field !== "niceToHave",
  );

  if (searchStateChanged && next.lastRecommendedListingIds.length) {
    const previous = next.lastRecommendedListingIds;
    next.lastRecommendedListingIds = [];
    changes.push({
      field: "lastRecommendedListingIds",
      operation: "derived",
      previous,
      current: [],
    });
  }

  if (searchStateChanged && next.selectedListingId) {
    const previous = next.selectedListingId;
    delete next.selectedListingId;
    changes.push({
      field: "selectedListingId",
      operation: "derived",
      previous,
      current: undefined,
    });
  }

  if (changes.length) next.revision = current.revision + 1;

  return {
    state: conversationStateSchema.parse(next),
    changes,
  };
}
