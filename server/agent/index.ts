import "server-only";

import { createAgentModelProvider } from "@/server/agent/provider";
import { getListings } from "@/server/listings/catalog";
import { RentalAgentOrchestrator } from "./orchestrator";

let orchestrator: RentalAgentOrchestrator | undefined;

export function getRentalAgentOrchestrator(): RentalAgentOrchestrator {
  orchestrator ??= new RentalAgentOrchestrator(
    createAgentModelProvider(),
    getListings(),
  );
  return orchestrator;
}
