# IMPLEMENTATION_GUIDE — Savor

> Companion to `PRD.md`. This is the build spec: architecture, dependencies, file layout, data + service contracts, the agent tool loop, and a phase-by-phase plan with ready-to-paste Claude Code prompts. Read `PRD.md` first for scope and rationale; this doc is the *how*.

**Claude Code prompt prefix (use every session):**
> Read PRD.md and IMPLEMENTATION_GUIDE.md first, then complete the following task:

---

## 0. Architecture at a glance

- **Client-only, local-first.** No backend in v1. The Expo app is the whole product; SQLite on-device is the source of truth.
- **Three service boundaries** the app talks to over HTTPS: OpenRouter (agent), Google Gemini (food images), USDA FDC (nutrition data).
- **Data flow:** user message → agent (OpenRouter, tool-calling) → tools read/write SQLite via Drizzle + fetch USDA → app-layer side effect generates & caches food images → UI re-renders cards + totals.
- **Keys live on-device.** The user enters their OpenRouter / Gemini / USDA keys during onboarding; they're stored in `expo-secure-store`. This keeps secrets out of the bundle and matches the PRD onboarding flow.
  - **Caveat to document:** on-device keys are fine for a personal/portfolio app. A *published, shared* app would proxy these calls through a thin backend (an optional Vercel edge function is the natural upgrade path, since you already know that stack). Note it as a v2 hardening step; do **not** build it for v1.

---

## 1. Tech stack & dependencies

Managed Expo workflow, TypeScript, `expo-router`.

**Core**
- `expo`, `expo-router`, `react-native`, `typescript`
- `expo-sqlite`, `drizzle-orm`, `drizzle-kit`
- `expo-secure-store` (API keys), `expo-file-system` (image cache), `expo-constants`

**Agent / data**
- `openai` (OpenAI SDK, pointed at OpenRouter — per your preference)
- Gemini image + USDA FDC → plain `fetch` in dedicated service files (no SDK needed)

**UI / motion**
- `react-native-reanimated`, `react-native-gesture-handler`
- `@shopify/react-native-skia` (polish phase)
- `expo-haptics` (polish phase)

Install order matters for Reanimated/Skia/Gesture Handler (native config). Let Claude Code follow each library's current Expo install steps rather than pinning versions here.

---

## 2. Project structure

```
savor/
  app/                          # expo-router routes
    _layout.tsx
    index.tsx                   # redirect → today's thread
    onboarding.tsx
    settings.tsx
    day/[date].tsx              # day thread (primary screen)
    summary/[date].tsx          # day summary (modal or screen)
    timeline.tsx                # catalog / magazine grid
  src/
    db/
      schema.ts                 # Drizzle tables
      client.ts                 # drizzle(openDatabaseSync(...))
      migrations/               # drizzle-kit output
    services/
      nutrition.ts              # USDA FDC search + macro mapping
      images.ts                 # Gemini image gen + local cache
      agent/
        client.ts               # OpenRouter client + fallback models
        tools.ts                # OpenAI-format tool schemas
        runAgent.ts             # the tool loop
        prompts.ts              # system prompt + image style template
    features/
      logging/                  # composer, card rendering glue
      timeline/                 # grid + zoom transition
    components/
      FoodCard.tsx  DayTotals.tsx  ChatComposer.tsx  MealTile.tsx
    lib/
      normalize.ts              # normalized food key
      keys.ts                   # secure-store get/set for API keys
      haptics.ts
    theme/                      # tokens (colors, type, spacing)
    shaders/                    # SkSL (polish)
  drizzle.config.ts
  app.config.ts
```

---

## 3. Data layer (Drizzle + Expo SQLite)

`src/db/schema.ts` — implements the PRD data model:

```ts
// days
id (pk), date (text, unique 'YYYY-MM-DD'),
goalTargetKcal (int), macroTargets (json: {protein,carbs,fat})

// messages
id (pk), dayId (fk→days.id), role ('user'|'assistant'|'tool'),
content (text), createdAt (int, epoch ms)

// entries
id (pk), dayId (fk→days.id), foodName (text), normalizedKey (text),
portion (text), kcal (real), protein (real), carbs (real), fat (real),
confidence (real 0–1), imageLocalUri (text, nullable), sourceRef (text),
createdAt (int)

// imageCache
normalizedKey (pk, text), localUri (text), promptUsed (text), createdAt (int)
```

`src/db/client.ts`:
```ts
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';
export const db = drizzle(openDatabaseSync('savor.db'));
```

Migrations: configure `drizzle.config.ts` for the `expo-sqlite` driver; run `useMigrations()` (from `drizzle-orm/expo-sqlite/migrator`) at app root so schema applies on launch. Generate migrations with `drizzle-kit generate`.

**`normalizedKey` rule** (`lib/normalize.ts`): lowercase, trim, strip quantity/units, singularize obvious plurals → e.g. `"2 Fried Eggs"` → `fried egg`. This key drives both image reuse and de-duplication. Keep it deterministic; it's a contract.

---

## 4. Service layer

### 4.1 Nutrition — `services/nutrition.ts`
- `searchFood(query): Promise<NutritionResult[]>`
- Calls USDA FDC: `GET https://api.nal.usda.gov/fdc/v1/foods/search?query={q}&pageSize=5&api_key={KEY}`
- Map `foodNutrients` → `{ kcal, protein, carbs, fat }` per 100g/serving; scale by parsed portion.
- Return top match + `confidence` heuristic (exact-ish name match = high).

### 4.2 Images — `services/images.ts`
- `getOrCreateImage(normalizedKey, foodName): Promise<localUri>`
  1. Check `imageCache` by `normalizedKey` → return cached `localUri` on hit.
  2. On miss: call **Gemini 2.5 Flash Image** (`gemini-2.5-flash-image`) with the shared **style template** from `prompts.ts`.
  3. Decode base64 image → write to `FileSystem.documentDirectory` via `expo-file-system`.
  4. Insert into `imageCache`; return `localUri`.
- **Consistency is the point:** every prompt uses the same style anchor (e.g. *"studio food photograph, soft diffused light, neutral seamless background, top-down, consistent plating, no text"*) + the food name. Do not vary the style per call.
- Failure → return a placeholder asset; never block logging.

### 4.3 Agent client — `services/agent/client.ts`
- OpenAI SDK configured for OpenRouter:
```ts
import OpenAI from 'openai';
export const llm = new OpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: await getKey('openrouter'),
  defaultHeaders: { 'HTTP-Referer': 'savor.app', 'X-Title': 'Savor' },
});
```
- **Fallback models:** OpenRouter accepts a `models: [...]` array for automatic fallback. It's an OpenRouter extension, so pass it as an extra body field on the request (the SDK forwards unknown params; cast if TS complains). Config:
  - `primary` (demo): `anthropic/claude-haiku-4.5` (or `google/gemini-2.5-flash`)
  - `models` fallback: `[primary, 'google/gemini-2.5-flash', 'deepseek/deepseek-chat']`
- **Streaming caveat:** the OpenAI SDK's streaming can be finicky in React Native. Non-streamed calls work fine for v1; if streamed token FX (polish) misbehave, drop to a `fetch`-based SSE reader for that one path.

---

## 5. Agent tool loop (`services/agent/runAgent.ts`)

**Tool schemas** (`tools.ts`, OpenAI function format) — the contract:
- `lookup_nutrition` → `{ query: string }`
- `log_food` → `{ foodName, portion, kcal, protein, carbs, fat, confidence, sourceRef }`
- `update_food` → `{ id, patch: {…partial entry} }`
- `delete_food` → `{ id }`
- `query_history` → `{ range?: string, food?: string }`
- `compute_day_totals` → `{}` (returns kcal + macros vs goal)

**System prompt** (`prompts.ts`) enforces: use tools for all data (never invent nutrition numbers); return concise, friendly, **non-judgmental** confirmations; respect the goal-neutral health principle; keep replies short. Structured data lives in tool calls, not prose.

**Loop:**
```
messages = [system, ...dayContext, ...recentHistory, userMessage]
resp = llm.chat(messages, tools, { models: fallbackArray })
while resp.finish_reason == 'tool_calls':
    for call in resp.tool_calls:
        result = execute(call)          # runs the real tool (SQLite / USDA)
        messages.push(toolResult(call.id, result))
    resp = llm.chat(messages, tools, { models: fallbackArray })
renderAssistant(resp.content)
```

**App-layer side effects (not LLM tools):**
- After any `log_food` succeeds → recompute + persist day totals; enqueue `getOrCreateImage(normalizedKey)` async, attach `imageLocalUri` to the entry when ready (card shows a shimmer placeholder until then).
- Validate every tool argument against a schema (zod) before touching the DB; reject/repair malformed JSON. This is the "structured JSON, never markdown" guardrail from the PRD.

---

## 6. Phase-by-phase plan

Each phase = one or more scoped Claude Code sessions. Ship Phases 0–3 before touching Skia.

### Phase 0 — Scaffold & data (3–5 days)
**Build:** Expo + expo-router app; Drizzle + expo-sqlite wired with migrations on launch; `days`/`messages`/`entries`/`imageCache` tables; `index.tsx` redirects to today and auto-creates a `days` row; a bare `day/[date].tsx` thread screen listing messages; secure-store key entry in `onboarding.tsx`.
**Done when:** app launches, creates today's day row, you can type a message and see it persist across a restart.

### Phase 1 — Agent tool loop + nutrition (≈1.5 wks) — *app becomes usable*
**Build:** `nutrition.ts` (USDA); `agent/client.ts` + `tools.ts` + `runAgent.ts` + `prompts.ts`; wire the composer so a user message runs the loop; implement `log_food/update_food/delete_food/lookup_nutrition/query_history/compute_day_totals`; `FoodCard.tsx` + `DayTotals.tsx`; zod validation on tool args.
**Done when:** "2 fried eggs, toast, black coffee" produces 3 correct cards + updated totals; "remove the toast" deletes it; all data round-trips through tools as validated JSON.

### Phase 2 — Image pipeline (4–5 days)
**Build:** `images.ts` (Gemini + cache + file write); shared style template; app-layer enqueue on new entries; shimmer placeholder → image swap on card.
**Done when:** each logged food gets a consistent studio-style image; re-logging the same food reuses the cached image (no second API call); offline → placeholder, no crash.

### Phase 3 — Views & navigation (≈1 wk)
**Build:** swipe/page between days (Reanimated); `timeline.tsx` magazine grid of `MealTile`s; pinch/zoom-out from day → timeline; tap tile → deep-link to that entry's day thread; `summary/[date].tsx`.
**Done when:** you can page days, zoom to the catalog, and jump back to a specific meal in-thread.

### Phase 4 — Polish (≈1 wk, cuttable)
**Build:** Skia shader image reveal + liquid-glass day/timeline transition; token-streaming FX; haptics; motion tuning. Per-platform haptics tuning here.
**Done when:** transitions feel premium; nothing here is required for the app to function.

### Phase 5 — Ship & document (2–3 days)
**Build:** EAS build config; record 60–90s case-study video; README with architecture diagram + the PRD resume bullet.
**Done when:** installable build exists (Expo Go / EAS) and the demo video is recorded.

---

## 7. Verification checkpoints (per phase)

Before marking a phase done, confirm with evidence — don't assume:
- **P0:** kill & relaunch app → today's messages persist.
- **P1:** log a 3-item meal, edit one, delete one → DB rows + totals match the UI exactly; inspect a raw tool call to confirm valid JSON.
- **P2:** log the same food twice → second time makes no image API call (check cache hit); airplane mode → placeholder path.
- **P3:** navigate days → timeline → back to a specific meal without losing state.
- **P4:** transitions run at 60fps on a real device (not just simulator).

---

## 8. Per-phase Claude Code prompts (paste-ready)

Prefix each with: *"Read PRD.md and IMPLEMENTATION_GUIDE.md first, then complete the following task:"*

- **P0:** "Scaffold the Expo + expo-router + TypeScript app per section 2. Wire Drizzle with expo-sqlite and on-launch migrations for the four tables in section 3. Implement index→today redirect that creates today's `days` row, a minimal `day/[date].tsx` thread that persists typed messages, and secure-store API-key entry in `onboarding.tsx`. Do not build the agent yet."
- **P1:** "Implement the nutrition service (section 4.1), the OpenRouter agent client with the fallback `models` array (4.3), the six tools (section 5), and the tool loop in `runAgent.ts`. Wire the composer to run the loop; render `FoodCard` + `DayTotals`. Validate all tool args with zod. No images yet."
- **P2:** "Implement `services/images.ts` per section 4.2 with the shared style template, Gemini 2.5 Flash Image generation, expo-file-system caching keyed by `normalizedKey`, and the app-layer enqueue-on-new-entry side effect. Add shimmer→image swap on `FoodCard`. Handle offline with a placeholder."
- **P3:** "Build day paging (Reanimated), the `timeline.tsx` magazine grid, the pinch-to-zoom day→timeline transition, tap-to-jump deep linking, and `summary/[date].tsx`. State must survive navigation."
- **P4:** "Add the Skia polish layer: SkSL image-reveal shader, liquid-glass day/timeline transition, token-streaming FX, and per-platform haptics. Keep all of it behind the existing working flows so nothing breaks if a shader fails."

---

## 9. Guardrails carried from the PRD

- Structured JSON via tools + zod, never markdown-parsed nutrition.
- Goal-neutral, non-judgmental agent tone; no restriction/shame mechanics.
- `confidence` always surfaced on cards.
- Image style anchor is fixed and shared — consistency over per-food creativity.
- Fallback `models` array configured from day one; demo build points at a reliable paid model.
- Keys on-device (secure-store) for v1; proxy is a documented v2 step, not built now.
