# PRD — Savor

> Conversational, AI-powered calorie tracker for mobile. Each day is a chat thread with a friendly agent that logs food into a real nutrition DB and generates style-consistent food imagery. Zoom out to a magazine-catalog timeline of every meal.

**Name:** Savor  _(alternates considered: Relish, Spread, Umami)_
**Target platform:** iOS + Android via Expo (React Native)
**Portfolio purpose:** Flagship **mobile** app + **AI Engineering** showcase
**Author:** Filan
**Status:** v1 scope locked

---

## 1. Product overview

**What Savor is:** a mobile calorie & nutrition tracker that replaces search-and-forms with a *conversation*. Instead of hunting a food database and tapping through fields, you tell a friendly AI agent what you ate in plain language ("2 fried eggs, toast, black coffee"). The agent looks up real nutrition data, logs structured entries, and generates a consistent, studio-style image for each food. Every day is its own chat thread; zoom out and your history becomes a scrollable, magazine-style visual catalog of everything you've eaten.

**Core mental model:** *a food diary that talks back.*
- **Days = threads** — one conversation per day.
- **Meals = beautiful cards + images** — structured, editable, visual.
- **History = a catalog** — a premium, image-first timeline you can scroll and tap back into.

**Who it's for:** people who find traditional trackers (MyFitnessPal-style) tedious and ugly — too much searching, tapping, and friction — and who want low-effort logging plus a delightful, visual record they actually enjoy opening.

**What makes it different:** conversational logging + auto-generated consistent food imagery + a genuinely premium native feel (gestures, spring physics, GPU shaders). Mainstream trackers are utilitarian and form-driven; Savor is fast to log and beautiful to browse.

**Primary surfaces (screens):**
1. **Day thread** — the chat where you log and correct food (primary screen).
2. **Timeline / catalog** — the zoomed-out, image-first history of all meals.
3. **Day summary** — calories + macros vs goal for the current day.
4. **Onboarding** and **Settings** (goals, model/provider config, data controls).

---

## 2. Positioning & goals

This project exists to prove two things at once:

1. **Mobile craft** — native-feeling gestures, spring physics, haptics, GPU shader effects (Skia). This is the evidence a mobile-portfolio reviewer looks for.
2. **AI Engineering** — a real tool-calling agent that turns natural language into structured, validated data against a real nutrition database, plus a cached multimodal image pipeline and provider-agnostic model routing.

**Non-goals (v1):** App Store publication, multi-user/social, cloud sync, wearable/HealthKit integration, barcode scanning, meal planning. All deferred to keep scope honest.

**Demo artifact:** TestFlight/Expo build + a 60–90s screen-recorded case-study video. The video is the portfolio deliverable.

---

## 3. Locked technical decisions

| Layer | Choice | Why |
|---|---|---|
| App framework | **Expo (React Native), TypeScript** | Reuses JS/TS; sellable as freelance mobile work; no Swift/Metal. |
| Animation/gesture | **Reanimated 3 + Gesture Handler** | Spring-y, native-thread animations; page-through-days + pinch-to-timeline. |
| Shaders / graphics | **React Native Skia (SkSL shaders)** | GPU shader effects (image reveals, liquid-glass, streaming FX) **without** Metal/Swift. |
| Local DB | **Drizzle ORM + Expo SQLite** | On-device source of truth; reuses existing Drizzle knowledge; offline-first story. |
| Agent | **OpenAI SDK → OpenRouter** (`https://openrouter.ai/api/v1`) | One key, many models; provider-agnostic routing + fallback; standardized OpenAI-style tool-calling. |
| Nutrition data | **USDA FoodData Central API** (primary), Open Food Facts (optional) | Real, free, comprehensive. |
| Image generation | **Nano Banana / Gemini 2.5 Flash Image** (~$0.03–0.04/image) | Fast, cheap, strong style + subject consistency. Newer Nano Banana 2 / Pro exist for 4K but aren't needed for v1. |
| Image cache | Local file cache keyed by normalized food name | Same food → same image; keeps cost near-zero. |

**Cost note:** USDA FDC is free. The agent runs through **OpenRouter** (OpenAI-compatible). Free models (`:free` / `openrouter/free`) cost $0 but are rate-limited (**50 req/day**, or **1,000/day after a $10 credit top-up**; 20 req/min) and volatile — models rotate out without notice and tool-calling reliability varies. For a repeatable demo, route to a cheap **reliable** paid model (`anthropic/claude-haiku-4.5`, `google/gemini-2.5-flash`, or DeepSeek) — cents for the whole demo. **Always configure a fallback `models` array** so a throttled/removed free model doesn't kill the agent. Image gen (Nano Banana) is the other paid piece; the per-food image cache keeps it near-zero. None of this is a real budget item at portfolio-demo volume.

**Health-framing principle (non-negotiable UX rule):** targets are goal-neutral (maintain / gain / lose), the agent's tone is supportive and non-judgmental, and the app never uses restriction-bait or shame mechanics. This is both the responsible way to build a calorie tracker and better product design.

---

## 4. Core features (complete)

Tagged **[v1]** must-have, **[polish]** cuttable spectacle, **[v2]** deferred.

### A. Conversational logging & agent
- **[v1] Day-as-thread chat** — one conversation per day; the primary logging surface.
- **[v1] Natural-language multi-item parsing** — "2 eggs, toast, black coffee" resolves into three separate entries in one turn.
- **[v1] Tool-calling agent** — the agent doesn't free-type data; it calls tools (below) and returns **structured JSON, never markdown**, validated against a schema.
- **[v1] Portion & quantity inference** — infers amounts ("a bowl of rice") and attaches a `confidence` value.
- **[v1] Conversational corrections** — "actually it was a large one" / "remove the toast" route through `update_food` / `delete_food`.
- **[v1] Day-context awareness** — the agent knows what's already logged today when it responds.
- **[polish] Response streaming** — token-by-token streaming, later dressed with shader FX.

**Agent toolset:**
- `lookup_nutrition(query)` — query USDA FDC
- `log_food(entry)` — add an entry
- `update_food(id, patch)` — edit an entry
- `delete_food(id)` — remove an entry
- `query_history(range | food)` — "how much protein this week?"
- `compute_day_totals()` — calories + macros vs goal

### B. Nutrition data
- **[v1] Real DB lookup** — USDA FoodData Central (primary); Open Food Facts optional for packaged items.
- **[v1] Macro breakdown per entry** — kcal, protein, carbs, fat.
- **[v1] Portion scaling** — quantities scale the macro values.
- **[v1] Confidence surfacing** — the `confidence` field is visible so estimates are honest.
- **[v1] Manual override** — any value on a card is editable by hand, not just via chat.

### C. Visual food imagery
- **[v1] Auto-generated food image** — one studio-style image per logged food.
- **[v1] Consistent styling** — a shared style/prompt template so every image looks like the same photo shoot (this is what makes the catalog cohere).
- **[v1] Image cache by normalized key** — same food → same cached image; controls cost and guarantees consistency.
- **[v1] Graceful fallback** — a clean placeholder when generation fails or the device is offline.

### D. Views & navigation
- **[v1] Day thread view** — chat + inline food cards.
- **[v1] Swipe/page between days** — spring-driven horizontal navigation.
- **[v1] Timeline / catalog view** — pinch/zoom-out into an image-first magazine grid of all meals.
- **[v1] Tap-to-jump** — tap a meal in the timeline to deep-link back to that moment in its day thread.
- **[v1] Date jump** — go directly to a specific day.

### E. Summary & insights
- **[v1] Daily summary** — calories + macros vs goal.
- **[v1] Progress indicators** — rings/bars, goal-neutral framing.
- **[v1] Agent history queries** — natural-language questions over past entries ("protein this week?").
- **[v2] Trends** — weekly/longer-range charts.

### F. Onboarding & settings
- **[v1] Goal setup** — maintain / gain / lose + daily targets (goal-neutral, no restriction framing).
- **[v1] Provider/model settings** — OpenRouter key, chosen model + fallback list.
- **[v1] Data controls** — clear/reset local data.
- **[v2] Profile basics** — optional biometrics for target suggestions.

### G. Persistence & offline
- **[v1] Local-first store** — Drizzle + Expo SQLite holds days, messages, entries, image cache, targets.
- **[v1] Offline viewing/editing** — browse and edit logged data with no network; network is only needed for new lookups and image generation.
- **[v2] Cloud sync** — Postgres-backed multi-device sync.

### H. Delight / premium layer
- **[polish] Skia shader transitions** — image reveals, liquid-glass day/timeline transitions.
- **[polish] Gesture-driven, spring-physics navigation** — Reanimated.
- **[polish] Haptics** — tuned per-platform.
- **[polish] Token-streaming visual FX** — shader-dressed streaming.

---

## 5. Complete app workflow (end-to-end)

### 5.1 First launch / onboarding
1. Welcome screen → short value statement.
2. **Goal setup** — pick maintain / gain / lose; app proposes goal-neutral daily targets (editable).
3. **Provider setup** — enter OpenRouter API key; pick primary model + fallback list (can ship with sensible defaults).
4. Land on **today's thread** (empty state with a friendly prompt to log a first meal).

### 5.2 Core logging loop (the main flow)
1. User opens **today's thread** and types/speaks naturally: *"2 fried eggs, toast, and a black coffee."*
2. Message is saved to `messages`; a streaming assistant response begins.
3. **Under the hood — agent tool sequence:**
   a. Agent parses the message into candidate foods + portions.
   b. Calls `lookup_nutrition` for each item against USDA FDC.
   c. Calls `log_food` for each resolved item → rows written to `entries` (with `confidence`).
   d. For each new food, checks `image_cache` by normalized key; on a miss, generates a studio-style image (Nano Banana) and caches it locally.
   e. Calls `compute_day_totals()` and returns a **structured JSON** result.
4. UI renders **food-entry cards** (name, portion, kcal, macros, confidence, image) inline in the thread.
5. **Daily totals** update (rings/bars vs goal).
6. New meal images appear in the timeline catalog.

### 5.3 Correction / edit loop
- **Conversational:** *"the toast was actually two slices"* → agent calls `update_food` → card + totals update in place.
- **Direct:** user taps a card and edits a value by hand → same tools/data path, no chat needed.
- **Removal:** *"remove the coffee"* → `delete_food` → card animates out, totals recompute.

### 5.4 Reviewing a day
- Scroll the thread to see all cards + the running summary.
- Open the **day summary** for calories + macros vs goal, goal-neutral progress indicators.
- Swipe left/right to **page between days** (spring transition); each day is its own thread.

### 5.5 Browsing history (timeline catalog)
1. From a day thread, **pinch / zoom out** → transition into the **timeline catalog** (Skia-driven in the polish phase).
2. Scroll a magazine-style, image-first grid of every meal across days.
3. **Tap any meal** → deep-link straight back to that entry's moment inside its day thread.

### 5.6 Offline behavior
- All logged data (threads, cards, cached images, totals) is available offline from SQLite.
- Editing existing entries works offline.
- Only **new** nutrition lookups and image generation require network; failures degrade gracefully (retry + placeholder image), never a crash.

---

## 6. Data model (Drizzle / SQLite)

- `days` — id, date, goal_target_kcal, macro_targets
- `messages` — id, day_id, role, content, created_at
- `entries` — id, day_id, food_name, normalized_key, portion, kcal, protein, carbs, fat, confidence, image_local_uri, source_ref
- `image_cache` — normalized_key (PK), local_uri, prompt_used, created_at

Rolling/history queries read from `entries`; `image_cache` is checked before any generation call.

---

## 7. Phased build plan (RN fundamentals first, shaders last)

| Phase | Deliverable | Est. |
|---|---|---|
| **0** | Expo + Drizzle/SQLite scaffold, day list, basic thread UI | 3–5 days |
| **1** | Agent tool loop (log/update/delete) + USDA FDC lookup + structured cards. **App is usable here.** | ~1.5 wks |
| **2** | Image generation + local cache + entry images | ~4–5 days |
| **3** | Timeline/catalog view + swipe-between-days + jump-back deep link | ~1 wk |
| **4** | **Polish (cuttable):** Skia shader reveals, liquid-glass transitions, token-streaming FX, haptics | ~1 wk |
| **5** | TestFlight/Expo build + case-study video + README writeup | 2–3 days |

**Total:** ~5–7 weeks accounting for first-time RN learning curve. Phases 0–3 = a complete, demoable app; Phase 4 is where the "premium" reputation is earned but can be trimmed under time pressure.

---

## 8. Portfolio output

**What to emphasize in the case study:** the agentic natural-language→structured-data loop, provider-agnostic OpenRouter routing, on-device Drizzle/SQLite, Skia GPU shaders (no Swift), and multimodal image consistency.

**Resume bullet:**
> Built a native mobile (Expo/React Native) AI food-logging app where a tool-calling agent parses natural-language meals into validated, structured entries against a real nutrition DB (USDA FDC), with provider-agnostic model routing + fallback via OpenRouter, an on-device Drizzle/SQLite store, a cached image-generation pipeline for style-consistent food imagery, and GPU shader-driven transitions via React Native Skia.

---

## 9. Known v1 limitations (document, don't hide)

- No cloud sync (local-only) — upgrade path: Postgres + sync in v2.
- No barcode/packaged-food scanning — Open Food Facts hook is the v2 path.
- Image gen and LLM calls require network + incur small cost.
- Nutrition estimates depend on FDC matching + agent portion inference; `confidence` field surfaces this honestly.
- OpenRouter free models are rate-limited and can rotate out without notice; a fallback `models` array is required, and the demo build should point at a cheap reliable paid model.

---

## 10. Platform & build strategy

**One codebase → iOS + Android.** That's the point of Expo/React Native, and it's a portfolio selling point in itself. The entire stack is cross-platform, including the graphics layer — **React Native Skia** (the same GPU engine behind Chrome/Flutter) runs SkSL shaders on both OSes, so the "premium feel" layer does not fork. Reanimated, Gesture Handler, Expo SQLite + Drizzle, and all API/agent calls are platform-agnostic.

**Dev environment (Windows):** the constraint is the OS you develop on, not the code.

| | Android | iOS |
|---|---|---|
| Local dev / emulator | Fully local on Windows | No iOS Simulator (needs macOS) |
| Test on real device | Free (Expo Go / dev build) | Free (Expo Go on a physical iPhone) |
| Store / TestFlight build | Local or **EAS Build** (cloud) | **EAS Build** (cloud, no Mac) + Apple Developer account **$99/yr** |

**Practical workflow:** develop and iterate Android fully on Windows; develop iOS via **Expo Go on a physical iPhone**; produce iOS builds through **EAS Build** (cloud, no Mac required).

**Cost reality:** the only hard cost is the **$99/yr Apple Developer account**, and only if you want TestFlight/App Store distribution. For a portfolio, a screen-recorded demo on your own iPhone via Expo Go covers iOS at $0 — keeping the project inside the zero-cost rule.

**Per-platform polish (Phase 4):** haptics and some gesture feel differ (iOS has a richer haptics API). Tune per-OS — minor, not a fork.
