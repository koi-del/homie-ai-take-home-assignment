<p align="right">
  <a href="./README.md">中文</a> | English
</p>

# Singapore Rental Assistant

This is the Homie AI engineering internship take-home project. The goal is to build an explainable, multi-turn conversational rental assistant for Singapore.

Users can describe rental needs in natural language. The assistant clarifies budget, location, property type, commute, lease length and lifestyle preferences, then retrieves and recommends listings from the supplied synthetic dataset.

## Product Design

I designed the product as a rental decision workspace, not just a chatbot. The intended users are people searching for homes in Singapore whose requirements are either incomplete or still changing: students, new workers, relocating families, couples comparing room versus whole-unit options, and users who need help navigating budget and location trade-offs.

The hard part of rental search is not one search query. It is an ongoing decision process:

- users often start with partial requirements, such as "near NUS" or "around S$1,000";
- requirements change during the conversation, for example from condo to HDB, or from a strict neighborhood to nearby alternatives;
- listing data is noisy, with missing fields, duplicate IDs, contradictory room information, suspicious rents and unknown fees;
- some questions cannot be answered exactly from the dataset, such as full commute time, live availability or whether rent is negotiable;
- some user requests involve nationality, ethnicity or other sensitive preferences, where the product must remain helpful while avoiding discriminatory filtering.

For that reason, the interface is split into two complementary areas:

- the conversation area handles natural-language clarification, follow-up questions, explanations and requirement changes;
- the evidence workspace shows the structured brief, shortlisted listings, match reasons, data gaps, verification points and side-by-side comparison.

This design lets users speak naturally while still seeing what the system actually knows. It also makes the recommendations auditable: the evaluator can tell whether a recommendation is grounded in supplied data instead of being a plausible but unverifiable paragraph.

## Product Thinking and Trade-offs

The core trade-off is: the model understands and explains language; deterministic code owns facts, retrieval and ranking.

I did not let the LLM freely choose listings from the raw dataset. That path is more likely to hallucinate, ignore dirty data or treat missing fields as facts. Instead, the LLM returns a schema-constrained intent and state patch. Filtering, ranking, caveats, confidence scoring and comparison are then handled by TypeScript. The final response model only sees a cleaned, validated and redacted evidence packet.

Hard cases are handled as follows:

- Incomplete needs: if budget, location or property type is missing, the agent asks one high-value clarification instead of presenting a long form.
- Conflicting needs: when there is no exact match, the system presents trade-off options, such as relaxing budget, area, lease, pets or property type, and calculates how many extra listings each change unlocks.
- "You decide" requests: when budget and destination are clear enough, the agent gives a best-effort recommendation instead of repeatedly asking whether the user wants a room or a whole unit.
- Sensitive requests: the system does not use nationality, ethnicity or similar tenant-preference fields for filtering or ranking. It explains the boundary politely and redirects the user to neutral criteria such as budget, location, lifestyle fit and communication needs.
- Commute questions: the supplied data only includes nearest MRT and walking time. The system does not invent full route duration. For destinations such as NUS, CBD or Jurong East, it uses area heuristics and asks the user to verify the full route with TransitLink or a map service.
- Rent negotiation: if the data does not say rent is negotiable, the system does not claim it is. It can only suggest what to ask based on fields such as direct owner, agent fee and listing route.
- Dirty data: duplicate IDs, suspicious rent, missing MRT, missing area or room-bedroom contradictions are not silently discarded. They become quality flags and reduce data confidence so the user knows what to verify before a viewing.

## Current Product Scope

The agent layer, chat API, multi-turn state, evidence workspace and listing comparison flow are connected.

The interface uses a conversation rail plus evidence workspace. Conversation is used for clarification and requirement changes; the workspace shows current constraints, shortlist, match evidence, verification caveats and comparison. This keeps natural-language interaction while making deterministic retrieval and data evidence the center of the product.

Main project structure:

- `app/`: Next.js pages, layout and server routes;
- `components/`: client UI components and interaction logic;
- `app/api/`: HTTP API boundary;
- `data/`: supplied listing data and sample conversations;
- `lib/listings/`: listing types, normalization and deterministic search;
- `lib/agent/`: agent contracts, Zod schemas and conversation state merging;
- `server/agent/provider/`: model provider adapter, function calling, retries and error classification;
- `server/agent/orchestrator.ts`: intent routing, state merge, retrieval, evidence packaging and fallback replies;
- `server/agent/retrieval.ts`: mapping from conversation state to search criteria;
- `server/agent/prompts/`: system prompts for turn analysis and grounded response generation;
- `server/config/`: server-side environment validation;
- `server/listings/`: server-side catalog loading.

Implemented product capabilities include:

- multi-turn conversation;
- structured living brief that updates as the user talks;
- listing normalization, deduplication and quality flags;
- filtering by budget, area, property type, room type, lease, date and lifestyle conditions;
- match score, match reasons and caveats;
- separate match score and data confidence;
- evidence sections for supplied facts, match evidence and verification points;
- hard filtering for residential area and softer ranking for work or school destination;
- commute responses that distinguish known MRT walking time from heuristic area fit;
- strict versus flexible budget handling;
- up-to lease versus exact lease handling;
- property aliases such as condo and condominium;
- structured conversation state with set, clear, replace, append and remove semantics;
- state conflict cleanup when the user changes room or listing type;
- sensitive-field redaction;
- function-calling validation with Zod;
- provider capability detection for Qwen 3.7 Max style models;
- retries and stable error codes for model, network and rate-limit failures;
- deterministic fallback replies when the model response fails;
- trade-off suggestions when no exact match exists;
- real listing previews for relaxed trade-off options;
- deterministic diversity control in the shortlist;
- streaming chat responses through SSE;
- user-controlled comparison of two to three listings;
- persistent workspace history with SQLite;
- bilingual UI with Chinese and English switching;
- draggable desktop split pane and mobile views.

## AI Agent System Design

The guiding principle is to let the model handle language, while application code handles facts and execution.

```text
User message
   ↓
LLM Function Calling: classify intent and emit a Zod-constrained state patch
   ↓
Conversation state machine: apply set / clear / replace / append / remove and fix conflicts
   ↓
Deterministic retrieval: filter hard conditions, score matches, generate reasons and caveats
   ↓
Listing evaluation: produce criteria-level evidence, fit tier and data confidence
   ↓
Evidence packaging: remove sensitive tenant preferences and keep only verifiable listing fields
   ↓
LLM grounded response: explain only from supplied state, listing evidence and policy notes
   ↓
If response generation fails: return deterministic fallback text while keeping state and recommendations
```

Commute handling is deliberately conservative. The data only provides nearest MRT and walking time, so the system never fabricates door-to-door commute duration. Sensitive requests are also handled conservatively: nationality, race, ethnicity and similar preferences are not used for ranking or filtering.

### Requirement Extraction and State Management

Each user turn first goes through intent analysis. The model cannot directly mutate business data. It returns a structured patch:

- `intent`: search, clarification, listing follow-up, concept explanation, trade-off, sensitive request or reset;
- `patch.set`: budget, destination, property type, lease, move-in date and lifestyle fields;
- `patch.clear`: old constraints the user has explicitly abandoned;
- `patch.collections`: replace, append or remove areas, property types, must-haves and nice-to-haves;
- `referencedListingId`: the listing currently being asked about;
- `needsClarification` and `missingCriticalFields`: whether the next action should be a question.

The output is validated with Zod before it reaches the state machine. The state machine then merges the patch and fixes conflicts. For example, when the user changes from a common room to a whole unit, room-specific state is cleared. When budget or location changes, stale recommendation IDs are removed so the evidence panel does not show outdated results.

### Retrieval and Recommendation

Recommendations are generated by deterministic retrieval, not by free-form model choice. Conversation state is mapped into search conditions:

- budget, listing type, room type, bedrooms, lease, move-in date, pets, cooking and utilities become hard or strong constraints;
- residential areas and destinations are handled differently: a desired living area is a stronger filter, while a school or workplace destination contributes to ranking and explanation;
- amenities, direct owner, agent fee, furnishing and aircon contribute to scoring and explanation;
- unknown or contradictory fields become caveats instead of invented facts.

Each listing receives a match score, fit tier, match reasons, criteria evidence and data confidence. The chat reply, shortlist, listing detail and comparison table all use the same recommendation object, so the interface remains internally consistent.

### AI Capabilities Used

The project uses three model capabilities:

- Function Calling to convert natural language into controlled state patches;
- grounded response generation to explain recommendations from validated evidence;
- streaming to send progress stages such as understanding the brief, checking listings and composing an answer.

The model is not used as the source of truth for retrieval or ranking because the assignment values grounding, robustness and dirty-data handling. Application code owns the recommendation logic.

## Engineering Implementation

### Tech Stack

- Next.js App Router for the website and API routes;
- React for the conversation UI, evidence workspace, shortlist, comparison table and mobile views;
- TypeScript for listing, state, recommendation and workspace contracts;
- Zod for validating model output, API input and persisted workspace data;
- Tailwind CSS for responsive layout, split panes, status chips and bilingual UI;
- Vitest for normalization, search, state machine, provider, replay and UI logic tests;
- Node.js 22 SQLite for anonymous workspace persistence;
- Railway and Dockerfile for deployment with a persistent volume.

### Data Flow

```text
data/listings.json
   ↓
Normalization and quality flags
   ↓
Server-side listing catalog
   ↓
User message + current conversation state
   ↓
LLM structured turn analysis
   ↓
State-machine merge and conflict cleanup
   ↓
Deterministic retrieval, ranking and evidence generation
   ↓
Grounded response generation
   ↓
Conversation UI + evidence workspace + SQLite workspace persistence
```

The frontend never receives raw sensitive tenant-preference fields. They remain server-side and are not included in the evidence packet used for recommendations.

### Dirty Data Handling

The supplied dataset includes missing fields, duplicates, non-standard values and contradictions. The project handles this by normalizing first, then preserving risk as explicit metadata:

- rent, size, date, room type, lease and boolean fields are normalized;
- duplicate ID, invalid rent, missing MRT, missing size, suspicious rent and room-bedroom contradiction are flagged;
- known facts and unknown facts are displayed separately in the recommendation evidence;
- data confidence is calculated separately from match score;
- negotiability, full commute route and live availability are never inferred when not present in data.

### Deployment

The live site is deployed on Railway:

```text
https://homie-ai-production.up.railway.app
```

Railway was chosen because the project needs a persistent Node.js service and a volume for SQLite history. Production uses a Dockerfile with Node.js 22. Railway injects the runtime port, and the SQLite file lives at `/app/.data/homie.sqlite` on a volume mounted at `/app/.data`.

Environment variables are configured through Railway Variables:

- `LLM_BASE_URL`
- `LLM_API_KEY`
- `LLM_MODEL`
- `LLM_TIMEOUT_MS`
- `LLM_MAX_RETRIES`
- `HOMIE_DB_PATH`

Local `.env.local` is not committed. `.env.example` documents the required fields.

## Development Process and Retrospective

I approached development in the order of "make the system trustworthy first, then make the experience smooth."

First, I set up the Next.js and TypeScript project and read the supplied data and 10 sample conversations. The goal at this stage was to understand the schema, dirty data, reference date `2026-07-28` and sensitive-field boundary.

Second, I implemented deterministic listing normalization and search. The main issue was noisy data: duplicate IDs, missing size, suspicious rent, room-bedroom contradictions and missing MRT information. Instead of dropping those listings blindly, I added quality flags and data confidence so that recommendations can still use the data while exposing risk.

Third, I connected the LLM. Early free-form replies could disagree with the right-side evidence panel. I fixed this by constraining the model to Function Calling plus Zod validation. The model identifies user intent and state changes; the app owns retrieval and recommendation.

Fourth, I tested against the 10 supplied sample sessions. Manual testing exposed several issues: the agent over-asked when users said "show me whatever you think is best"; selected-listing follow-ups did not always update the evidence panel; sensitive-request responses needed more care; no-match trade-offs explained the compromise but did not show real listing previews. I added best-effort recommendation logic, selected-listing synchronization, a sensitive-request policy branch, trade-off listing previews and semantic assertions.

Fifth, I redesigned the frontend experience. The first UI behaved more like a backend dashboard. It was then reshaped into a conversation area plus evidence workspace, with resizable columns, history, saved homes, comparison, bilingual switching and streaming output.

Finally, I deployed to Railway. Because the app stores user history with Node.js SQLite, deployment needed persistent storage. I added a volume at `/app/.data`, configured the production database path, and verified `/api/health`, `/api/chat` and `/api/workspace` online.

Design notes live in `DESIGN.md`; product constraints and long-term facts live in `PRODUCT.md`.

## Local Development

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

## Common Commands

Type check:

```bash
npm run typecheck
```

Production build:

```bash
npm run build
```

Start production build:

```bash
npm run start
```

Run a real-model Function Calling smoke test:

```bash
npm run smoke:llm
```

Run a full agent smoke test:

```bash
npm run smoke:agent
```

Replay all 10 supplied sample conversations with semantic assertions:

```bash
npm run replay:llm
```

`npm test` uses scripted providers and replays all 10 supplied conversations, 43 user turns total, without network requests. `replay:llm` calls the configured model and checks semantic behavior such as sensitive requests, cold-start clarification, listing follow-ups, requirement changes and evidence-backed recommendations.

Current regression state:

- 71 local tests passing;
- all 10 supplied sessions replayed with 43 turns;
- semantic issue count: 0 in the last full replay;
- deterministic fallback preserves state and recommendations when model calls fail.

### Workspace Persistence

The workspace API is `GET /api/workspace` and `POST /api/workspace`. The server uses Node.js 22 built-in SQLite. By default, the database is written to `.data/homie.sqlite`, which is ignored by Git.

On first visit, the browser receives an HttpOnly `homie-user-id` cookie. Each browser user gets an isolated workspace. The system persists:

- basic workspace profile and locale;
- search title, full conversation and latest state;
- structured rental requirements, recommendations and selected listing;
- two to three comparison listing IDs.

The left sidebar reads session history from the database. Clicking a previous search restores the historical conversation instead of making a new model request.

Ranking evaluation:

```bash
npm run evaluate:ranking
```

This command currently includes five deterministic checks and must pass before release.

## API Overview

Health check:

```text
GET /api/health
```

Listing search:

```text
GET /api/listings?maxRent=1000&area=east&listingType=room
```

Supported listing search parameters include:

- `maxRent`
- `area`
- `propertyType`
- `listingType`
- `roomType`
- `bedrooms`
- `minBedrooms`
- `minSizeSqft`
- `minOccupants`
- `maxLeaseMonths`
- `availableBefore`
- `cookingRequired`
- `petFriendlyRequired`
- `utilitiesRequired`
- `requiredAmenities`
- `preferredAmenities`

The listing API returns normalized listings, match score, match reasons, quality flags and reference date. Sensitive `tenantPreferences` are not returned to the frontend.

Chat:

```text
POST /api/chat
```

Minimal request:

```json
{
  "message": "I need a common room in Tampines under S$1,200.",
  "history": []
}
```

Later turns pass the previous `state` back and include up to 12 completed messages in `history`.

Successful responses include:

- `mode`: the frontend interaction mode;
- `assistantMessage`: grounded natural-language reply;
- `state` and `stateChanges`: full requirements and changes in this turn;
- `recommendations`: safe listing evidence, reasons and caveats;
- `relaxationOptions`: trade-off options when there is no exact match;
- `analysis`: intent and confidence;
- `degraded`: whether deterministic fallback was used.

When the frontend sends `Accept: text/event-stream`, `/api/chat` streams:

- `status`
- `delta`
- `complete`
- `error`

## Online Verification

Production site:

```text
https://homie-ai-production.up.railway.app
```

Verified online:

- `/api/health` returns `ok: true`, model `qwen3.7-max`;
- `/api/listings` reads the supplied listing catalog and uses reference date `2026-07-28`;
- `/api/chat` returns recommendation mode and five listing recommendations for a sample search;
- `/api/workspace` can write and read session history from SQLite;
- SSE returns status events.

## Future Improvements

With more time, I would improve:

1. Playwright browser regression tests for new search, history restore, comparison, language switching, streaming and mobile views;
2. real route data or a map API for door-to-door commute estimates, while still separating verified facts from estimates;
3. richer ranking explanation that shows how each requirement contributes to the score;
4. preference learning for non-sensitive habits such as direct owner, low deposit, short lease or included utilities;
5. a pre-viewing checklist for questions about contract, deposit, agent fee and availability;
6. account login so users can recover saved searches and homes across devices;
7. custom domain, monitoring, redacted request logs and error alerts for longer-term demo use.

## Data Note

The project uses the supplied `data/` directory.

All listing data is synthetic and does not represent real homes.
