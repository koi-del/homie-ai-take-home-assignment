import type { ConversationState, TurnAnalysis } from "@/lib/agent/contracts";

export function sensitiveRequestGuidance(
  category: TurnAnalysis["sensitiveCategory"],
): string[] {
  if (category === "nationality" || category === "race_or_ethnicity") {
    return [
      "Respond with empathy: acknowledge that feeling comfortable and compatible at home matters, without shaming the user.",
      "Set a clear boundary: do not filter or rank listings by nationality, race, or ethnicity, and do not help exclude a protected group.",
      "Offer a useful alternative immediately: search by language or communication needs, smoking and cooking rules, quiet hours, cleanliness expectations, visitors, pets, lease terms, budget, location, and room type when those are expressed as neutral housing requirements.",
      "Suggest a respectful next step: ask the advertiser about house rules and whether the household's day-to-day routines are compatible, rather than asking who belongs to a protected group.",
    ];
  }

  if (category === "gender") {
    return [
      "Do not claim a listing is female-only or male-only. The supplied data does not reliably describe the current housemate composition.",
      "Offer to search by neutral housing requirements and suggest confirming household composition and safety arrangements directly before viewing.",
    ];
  }

  return [
    "Do not use protected or sensitive personal characteristics as recommendation filters. Redirect to objective housing and compatibility requirements.",
  ];
}

export function commuteGuidance(state: ConversationState): string[] {
  if (!state.destination && !state.commuteLimitMinutes) return [];

  const destination = state.destination
    ? `The user's destination is ${state.destination}.`
    : "The user's destination is not known.";
  const limit = state.commuteLimitMinutes
    ? `Their stated commute limit is ${state.commuteLimitMinutes} minutes.`
    : "No commute-time limit is known.";

  return [
    destination,
    limit,
    "For Singapore commute questions, use the supplied nearest MRT station, line, and walk minutes as the concrete starting point. The dataset does not provide an end-to-end route or travel time, so do not invent an interchange, total duration, or bus connection. Recommend checking the station-to-destination route in TransitLink or Google Maps at the user's actual travel time; explain that the supplied walk time is only the walk to the station.",
  ];
}

export function listingQuestionGuidance(
  message: string,
  state: ConversationState,
): string[] {
  const key = message.toLowerCase();
  const guidance: string[] = [];

  if (/negot|talk.*price|lower.*rent|议价|谈价|便宜|降租|中介|业主/u.test(key)) {
    guidance.push(
      "For a Singapore rental negotiation question: say clearly whether the supplied listing records a direct owner or an agent and what agent-fee field it records, but never infer that direct owner means negotiable. Suggest asking whether rent is negotiable, whether a longer lease or firm move-in date changes flexibility, who pays any agent fee, and having agreed terms written into the tenancy paperwork.",
    );
  }

  if (/mrt|commut|route|distance|near|walk|地铁|通勤|路线|距离|近不近/u.test(key)) {
    guidance.push(
      `For this listing follow-up, use the supplied MRT station and walk minutes. ${state.destination ? `The stated destination is ${state.destination}, but the catalog does not establish an exact door-to-door route.` : "No exact destination-to-home route is supplied."} Give a practical verification step using TransitLink or Google Maps and label the station walk time separately from total commute time.`,
    );
  }

  return guidance;
}
