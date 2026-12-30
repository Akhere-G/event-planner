# TripTrack: feature implementation review (2–12 November 2026)

> **Snapshot.** `origin/main` at `388fd70` (12 Nov 2026), plus two things that are *not* on `main`: the closed cost-estimate PRs (#21, #26) and the Google Calendar rewrite, which is **open as PR #41** (`feat/google-calendar-sync`, 16 commits, 84 files, +4215/−66 at the time of writing; I read it from the local worktree `../event-planner-app-gcal`, which was clean and at the PR's 16-commit head when I last checked, though earlier in my research the frontend was still uncommitted, so re-check the frontend description against the PR). Everything here was read from the repository, `git log`, `gh pr list`, the planning documents in `_plans/` and the notes saved during the work. I did **not** run the test suites, run migrations, or call any external API while writing this, so claims about runtime behaviour come from reading code unless stated otherwise.
>
> **Evidence labels.** **[Confirmed]** means a commit message, PR title, code comment, plan document or saved note says it. **[Inference]** means it is my reading of the code, and you should treat it as a hypothesis to check before defending it in an interview. Where I found no recorded reason for a decision I say so rather than invent one.

---

## 1. Executive summary

### 1.1 What was built

Between 2 and 12 November, 18 PRs were merged to `main` (#14–#18, #24, #25, #30–#40; #25 was merged into the PR1 branch and reached `main` through #24), and 9 more were opened and closed without merging (#19–#23, #26–#29). Together they turned a trip-itinerary CRUD app into a collaborative planner with:

| Capability | What the user gets |
|---|---|
| **AI proposals, never AI writes** | Every AI feature (fill a day, optimise days, plan a whole trip, packing list, natural-language edits) produces a *proposal*: a list of create/update/delete ops the user ticks and applies in one transaction |
| **Background AI execution** | AI work runs as a queued task (Cloud Tasks in production), with progress, retries, cancellation, expiry and "stale proposal" detection |
| **Trip preferences, stepper and prompt-to-trip** | A five-step trip form, saved preferences, and a one-box "describe your trip" flow that creates an empty trip and queues its plan |
| **Flights** | Search by route (SerpApi) or flight number (OAG), multi-leg journeys, airport directory, flight-aware AI planning |
| **Live co-editing** | Presence avatars, per-day viewers, and cache invalidation when another member saves |
| **Budget and expenses** | Splitwise-style splitting, balances, settle-up, and foreign-currency expenses converted at the spend-date rate |
| **Public templates** | Publish a trip as a template, browse (list + map), clone onto a new start date; 13 premade destination templates and travel-guide pages |

### 1.2 What the PR table said versus what actually happened

The table you gave me is the *plan*. The repository tells a different story, and it is the more interesting one:

| Feature | PR(s) | State on `main` | Merged | Migration |
|---|---|---|---|---|
| PR0 Foundation | #14 | Merged | 2 Nov | `c7d8e9f0a1b2` |
| PR1 Change-set preview | #18, follow-ups #24, #31 | Merged | 2 Nov / 7 Nov | none |
| PR2 Preferences, stepper, AI generation | #25 (into PR1 branch), reached `main` via #24 | Merged | 3 Nov / 7 Nov | `d8e9f0a1b2c3` |
| PR8 Flights | #15, then reworked by #33 | Merged | 7 Nov / 10 Nov | `f1e2d3c4b5a6` |
| PR9 Live co-editing | #16 | Merged | 7 Nov | none |
| PR5 Budget and expenses | #17 | Merged | 8 Nov | `d1e2f3a4b5c6`, `a7b8c9d0e1f2` |
| **Background AI tasks** (not in your table) | #32 | Merged | 9 Nov | `b4c5d6e7f8a9` |
| PR6 Currency | #20 **closed**, rebuilt as #34 | Merged (as #34) | 11 Nov | `e2f3a4b5c6d7` |
| PR4 NL editing | #19 **closed**, rebuilt as #35 | Merged (as #35) | 11 Nov | none |
| PR7a Cost estimates (backend) | #21 **closed** | **Not on `main`** | — | `04bf52d2d617` (branch only) |
| PR7b Cost estimate UI | #26 **closed** | **Not on `main`** | — | none |
| PR10 Public templates | #23 **closed**, rebuilt as #38–#40 | Merged (as #38) | 12 Nov | `c3d4e5f6a7b8` |
| PR3 Trip builder | #28 **closed**, rebuilt as #36; plus AI provider adapters #37 | Merged (as #36) | 11 Nov | none |
| PR11a/b Google Calendar | #27, #29 **closed**; rewrite is **#41 (open)** | **Not on `main`** | — | `3b9c1e5a7d20` (v1, abandoned), `7f3a9c1d5b2e` (#41) |

Three things in this table are worth being able to explain:

1. **Stacked PRs did not survive contact with a moving `main`.** The plan was a chain of PRs, each containing the previous branches, merged in a fixed order (see `_plans/COMPETITIVE_FEATURES_PR_GUIDE.md`). `main` then moved under them (the background-task system in #32 removed the very endpoints PR3/PR4/PR7 were built on). PR3, PR4, PR6 and PR10 were rebuilt from `main` as `-v2` branches. PR7 was not rebuilt (it is stale and needs redesign), and PR11 was rewritten as #41, which is still open. See §4.10.
2. **Several decisions in the original plan were reversed during the build** (flights became searchable instead of manual-entry; the multi-turn trip-builder chat became a single prompt box; the per-user home currency was dropped). The reasons are only partly recorded; I mark which.
3. **An unplanned piece of platform work (#32, background AI tasks) became the most load-bearing part of the AI features.** It is described in §3.7 and sits in the dependency order *before* PR6/PR4/PR3 even though it is not in your table.

### 1.3 How the pieces fit together

Three internal "spines" carry most of the features, and each new feature plugs into one or more of them:

```
            ┌────────────────────────── 1. CHANGE-SET OPS ──────────────────────────┐
            │  {op: create|update|delete, entity, id?, data, reason, label?, base?} │
            │  validated by each entity's Marshmallow schema, applied in ONE txn    │
            └───────────────┬───────────────────────────────┬───────────────────────┘
                            │                               │
   AI features produce ops  │                               │  Templates are stored as ops
   (fill day, optimise,     │                               │  (relative days) and cloned
   generate trip, edit)     │                               │  through the same applier code
                            ▼                               ▼
            ┌──────── 2. AI PROPOSAL LIFECYCLE (ai_tasks table) ────────┐
            │ queued → running → ready → accepted | rejected | expired   │
            │ (+ failed, cancelled, empty); staleness via row snapshots  │
            └───────────────┬───────────────────────────────────────────┘
                            │ notifies through
                            ▼
            ┌──────── 3. REALTIME CHANGE TRACKER (SQLAlchemy events) ────┐
            │ after_flush collect → after_commit emit trip:changed       │
            │ presence in Redis; same socket carries ai_task:changed     │
            └───────────────────────────────────────────────────────────┘
```

Data features hang off these: **expenses** and **flights** are entities in the change-set vocabulary and the realtime tracker; a priced **flight** creates an **expense** in the same transaction; **currency** conversion is a property of the expense; **templates** snapshot and replay ops; the **trip builder** is "create a trip, then enqueue the `generate_trip` task"; and the (unmerged) **calendar sync** was designed to subscribe to the same change tracker.

### 1.4 Headline engineering ideas (the ones I would lead with in an interview)

1. **Make AI output a reviewable data structure, not a side effect.** The `ChangeOp` list, applied atomically and re-validated at accept time with the accepting user's role, is why five very different AI features share one safety story.
2. **Separate "stage" from "commit".** Splitting services into flush-only `stage_*` helpers plus thin committing wrappers (PR0) is what made atomic multi-entity apply, atomic template cloning, flight-plus-expense creation and proposal acceptance possible without a unit-of-work framework.
3. **Treat the AI as an untrusted client.** A layer of `EntityValidator`s (times converted local→UTC in code, places geocoded, flight clashes rejected, ids checked against what the model was shown) sits between the model's JSON and the schema layer.
4. **Use the database as the coordination point for background work.** Conditional `UPDATE ... WHERE status=...` claims, a heartbeat lease, `SELECT ... FOR UPDATE` on the trip row to serialise enqueues, and Cloud Tasks only as a delivery mechanism.
5. **Broadcast *that* something changed, not *what*.** The realtime payload carries entity names, never data, so access control stays in the REST layer and the client just invalidates RTK Query tags.

---

## 2. Architecture overview

### 2.1 Runtime topology

```
 Browser (React 19, RTK Query, socket.io-client)
   │  REST /api/*  (cookie session, credentials: "include")
   │  WebSocket /socket.io  (session cookie, or access_code in the auth payload)
   ▼
 Flask app (gunicorn: 1 worker × 100 threads; Flask-SocketIO in threading mode)
   │            │                │                       │
   │            │                │                       └─► External APIs
   │            │                │                            Gemini → Groq → Bedrock (AI fallback chain)
   │            │                │                            Google Places / Timezone (geocoding, hours)
   │            │                │                            SerpApi (route search), OAG (flight number)
   │            │                │                            Frankfurter / ECB (exchange rates)
   │            │                └─► Redis  (rate-limit store, Flask-Caching, Socket.IO message queue,
   │            │                            presence + connection hashes)
   │            └─► Cloud Tasks ──HTTP + OIDC──► POST /api/internal/ai-tasks/<id>/run  (same service)
   ▼
 MySQL (Aiven in dev/prod; SQLite only for pytest)
```

Deployment facts [Confirmed]: the root `Dockerfile` runs `flask db upgrade` then `gunicorn --workers 1 --threads 100` on start; `docker-compose.yml` adds Redis; `_plans/ai_tasks_gcp_runbook.md` documents the Cloud Run + Cloud Tasks setup; CI (`.github/workflows/ci.yml`) runs `pytest`, `eslint` and `tsc -b && vite build`.

### 2.2 Backend layering

`routes/` (thin: decorators, schema load, call service, `api_response`) → `services/` (business logic, transactions) → `models/` (SQLAlchemy 2 typed `Mapped[...]`). Marshmallow schemas in `schemas/` validate every payload. Four packages are new this fortnight and are worth knowing by name:

| Package | Role |
|---|---|
| `src/ai_entities/` | What the AI may *see* (`describers/`) and *change* (`validators/`), per entity, behind factories |
| `src/ai_tasks/` | Task handlers, registry, runner (claim/lease/retry), dispatchers (Cloud Tasks / thread / inline), snapshots (staleness), notifier |
| `src/realtime/` | Socket.IO handlers, SQLAlchemy change tracker, Redis presence and connection stores |
| `src/services/ai_providers/`, `src/services/flight_providers/` | Adapter + ordered-fallback packages for third-party APIs |

Not yet on `main`: `src/calendar_sync/` (§3.13).

### 2.3 Frontend layering

`features/<name>/{components,services,schemas,hooks,types.ts,utils.ts}`. Server state lives in RTK Query slices injected into one `apiSlice` (cache tags are the invalidation language); client forms use `react-hook-form` + `yup`; every API-driven view uses the shared `StateGate`; every mutation reports through `sonner` toasts. The realtime layer (`features/realtime/entityTags.ts`) translates backend entity names into RTK Query tags, which is the only place the two vocabularies meet.

### 2.4 Extension points (Open/Closed in practice)

These are deliberate, and each was exercised at least once this fortnight:

| To add… | You write… | Registry |
|---|---|---|
| A new AI task | an `AiTaskHandler` subclass (`task_type`, `params_schema`, `conflict_scope`, `run`) | `@register` in `ai_tasks/registry.py`; **no migration** (type is a validated string) |
| A new entity the change set can touch | a `ChangeSetApplier` subclass | `_APPLIER_CLASSES` in `change_set_appliers.py` |
| A new entity the AI may edit | an `EntityValidator` and an entity describer | `EntityValidatorFactory` / `EntityDescriberFactory` |
| Staleness detection for it | one `select(id, updated_at)` | `_SELECTS` in `ai_tasks/snapshots.py` |
| A new live-updating model | `register_tracked_model(...)` backend + an entry in `TRIP_ENTITY_TAGS` frontend | `realtime/change_tracker.py`, `entityTags.ts` |
| A new AI vendor | an `AiProvider` subclass | `AiProviderFactory.PROVIDERS` (order = fallback order) |
| A new flight data vendor | a `FlightApiProvider` / `FlightNumberProvider` | `flight_providers/factory.py` |
| (rewrite, unmerged) a new synced calendar entity | an `EntitySyncMapper` | `calendar_sync/mappers/registry.py` |

### 2.5 Conventions that shaped the code

From `AGENTS.md`/`CLAUDE.md` and the saved notes: protected routes use `@login_required` or `@itinerary_access_required`; responses go through `api_response`; models carry `AuditMixin`; payloads are validated by Marshmallow; **no Python comprehensions** (plain loops) and ruff `E,F,W,B,C4,SIM,UP,RET,ERA,PIE,RUF`; frontend uses semantic theme classes, `StateGate`, `toast`. The comprehension rule arrived mid-fortnight, so PR0/PR5-era code (`events_service.py`, `expense_service.py`) still contains comprehensions while later code (AI tasks, templates, calendar) does not. I ran `ruff check` with those rule sets (read-only) and it reports 155 findings on `src/`, concentrated in older files (`src/__init__.py`, `notification_service.py`, models using `Optional`/`List`). That is a gap against the stated standard, not a regression from one feature; see §6.

---

## 3. Feature-by-feature breakdown

Each feature follows your ten headings. Sections are deliberately compact; where something is not on `main` I say so at the top.

### 3.0 Dependency order used below

`PR0 → PR1 (+#24 appliers) → PR2 → PR8 → PR9 → PR5 → background AI tasks (#32) → PR6 → PR4 → PR7a/b (not merged) → PR10 → PR3 (+#37) → PR11a/b (not merged)`.
This follows your table, with #32 inserted where it actually landed because PR4, PR3 and the AI half of PR2 depend on it.

---

### 3.1 PR0: Foundation (#14, merged 2 Nov)

**Commit:** `c1f31f7` "Add foundation for AI previews, budgets and realtime" (19 files, +555/−211). **Migration:** `c7d8e9f0a1b2` (down: `5d67e955186a`).

**1. Architecture.** Five independent changes, packaged as one PR because every later feature needed them:

- **Concurrency model.** `gunicorn --workers 1 --threads 100` in `Dockerfile` and `event-planner-app-backend/Dockerfile`; Redis service in `docker-compose.yml` (`STORAGE_URI=redis://redis:6379/0`).
- **Stage vs commit.** `events_service`, `accommodation_service`, `packing_item_service`, `wishlist_service` each gained `stage_create_*`/`stage_update_*`/`stage_delete_*` that `flush()` and never commit, and the public functions became `try: stage…; commit() except: rollback(); raise` wrappers.
- **Trip-timezone day fix.** AI "Fill in day"/"Optimise day" used to pick a day's events by UTC date. Work is now done in the trip's wall-clock time and converted back to UTC in code (`utils/trip_time.py`: `to_trip_local`, `trip_local_to_utc`).
- **Viewers blocked from AI writes.** The AI routes are restricted to admin/editor and the menu items are hidden for viewers in `DayCard.tsx`.
- **`itineraries.budget_amount_gbp`** (`Numeric(12,2)`, nullable), with schema support.

**2. Data flow (the timezone fix).** `ai_services` renders the trip's events to the model as local wall-clock times (`to_trip_local`); the prompt demands local `YYYY-MM-DDTHH:MM:SS` with no offset; the model's answer is converted by `trip_local_to_utc`, which *ignores any offset the model adds anyway* (see its docstring). Storage and the API stay UTC.

**3. Database and migrations.** One nullable column, so the migration is trivially safe. It is also the head that the rest of the chain is built on (§4.8).

**4. Engineering decisions.**
- **[Confirmed]** One worker with 100 threads is "ready for websockets" (commit message). `async_mode="threading"` rather than gevent is explained in a code comment in `src/__init__.py`: gRPC in the Gemini SDK conflicts with gevent.
- **[Confirmed]** The `stage_*` split exists to "let later AI change sets apply in a single transaction" (commit message).
- **[Confirmed]** Redis is added "for shared rate limits"; it later also backs the cache, the Socket.IO queue and presence.

**5. Trade-offs.**
- **[Inference]** *One process, many threads* gives simple shared state and websockets without gevent, but all threads share the GIL and one crash takes down every in-flight request on that instance. Horizontal scale is by instances, not workers.
- **[Inference]** I found no explicit SQLAlchemy pool settings (`SQLALCHEMY_ENGINE_OPTIONS` only sets TLS in PROD). The defaults are `pool_size=5, max_overflow=10`, i.e. 15 connections for 100 threads. That mismatch is the likely reason `release_connection()` (`utils/db_utils.py`) exists: it commits to give the connection back before a slow AI/network call. No `pool_pre_ping`/`pool_recycle` is set either, which matters on a hosted MySQL that closes idle connections.
- The rewrite of four services was mechanical and large (+143/−143 lines in `events_service.py` alone), accepted in return for testable single-purpose functions.

**6. Performance and scalability.** The point of the PR is *capacity shape*, not speed. The thread count is a ceiling on concurrent requests *and* (later, PR9) on concurrent websockets per instance, because in threading mode each WebSocket holds a thread for its lifetime **[Inference, from how Flask-SocketIO threading mode works; not measured]**.

**7. Security.** Viewers could previously trigger AI writes; now `@itinerary_access_required(allowed_roles=[ADMIN, EDITOR])` guards them and tests assert a 403.

**8. Code quality.** Behaviour-preserving refactor covered by existing plus new tests (`test_events_service.py`, `test_ai_services.py`, `test_ai_routes.py`). One unrelated flaky test (`test_register_success`) was made order-independent in the same PR.

**9. UI/UX.** Viewers no longer see AI menu items they cannot use, which removes a "click, then get a 403" dead end.

**10. Lessons.** Decide your transaction boundary *before* you build features that need atomicity; the stage/commit split cost one PR now and saved a framework later. And: store UTC, *think* in the trip's local time, and never let a model emit offsets.

---

### 3.2 PR1: AI change-set preview (#18 → follow-ups #24, #31)

**Commits:** `7d3b108` (preview), `9c90fdc` (appliers refactor), later reworked by #32. **Migration:** none.

**1. Architecture.** The central abstraction of the whole fortnight:

- `ChangeOp` (`services/change_set_types.py`): `{op, entity, data, reason, id?, label?, base?}`.
- `change_set_service.apply_change_set(itinerary_id, ops, user_id, role, *, commit=True)` validates **every** op first (`validate_ops` collects errors by op index) and only then stages and commits all of them.
- `ChangeSetApplier` ABC (`services/change_set_appliers.py`): `prepare` (validate with the entity's existing Marshmallow schema), `preview`, `apply`, and per-op `create/update/delete`. Eight concrete appliers on `main`: trip, event, accommodation, packing item, wishlist, wishlist item, expense, settlement. `ChangeSetApplierFactory.create(entity, itinerary_id, user_id, role)`.
- Original (#18) surface: `POST /itineraries/<id>/changes/apply`, `POST /ai/suggest-events/<id>/preview`, `POST /ai/optimise-events/<id>/preview`, frontend `ChangePreviewModal`.
- Current surface (after #32): proposals are stored as `ai_tasks` and accepted through `POST /itineraries/<id>/ai-tasks/<task>/accept` (§3.7). The preview UI became `ProposalReviewModal` + `ChangePreviewList`.

**2. Data flow.** Original: Fill-in-day → preview route → AI → ops (nothing saved) → modal (untick ops) → `changes/apply` → one transaction. Today: same idea with a task in the middle (§3.7).

**3. Database.** None. Ops are JSON in `ai_tasks.result_ops` after #32. Hard cap `MAX_OPS_PER_CHANGE_SET = 60` (`schemas/change_set_schema.py`).

**4. Engineering decisions.**
- **[Confirmed, code docstring]** Validate with the entity's *existing* schema, so there is no second validation code path to drift.
- **[Confirmed, #24 title]** The per-entity `if/elif` in `change_set_service.py` was refactored into appliers so a new entity is "a class plus one registry entry".
- **[Confirmed, PR guide]** The refactored `apply_change_set` initially rolled back the session on validation errors, which broke a downstream test; validation now runs before anything is staged.

**5. Trade-offs.** Ops are untyped JSON in a column: flexible, but no database-level referential integrity from an op to the row it targets (hence the snapshot/staleness mechanism in #32). Atomic all-or-nothing means one bad op blocks the batch; the preview lets users untick it, and `validate_ops` reports *all* errors by index rather than the first.

**6. Performance.** Each op runs its own lookups (`get_event` per update, link validation per expense), so a 60-op apply is up to a few hundred small queries in one transaction. Acceptable at this scale; no batching.

**7. Security.** Authorization is re-evaluated at apply time with the *accepting* user's role (`role` is threaded into every applier). `TripChangeSetApplier.update` requires admin; expense appliers call `_require_self_unless_admin` for payer changes. A stored proposal cannot be used to escalate beyond what the accepting user could do by hand.

**8. Code quality.** Strong: small classes, one factory, 34 tests across `test_change_set_service.py` and `test_change_set_appliers.py`. Weakness: `ChangeSetApplierFactory.create` raises a bare `ValueError` for an unknown entity rather than an `AppError`, so it would surface as a 500 if a stored op were ever corrupted.

**9. UI/UX.** The user never sees an AI change take effect without a review step; each op carries a one-line `reason`; the review modal grew into area sections, kind filters and a summary footer (`ProposalReviewModal`, `ProposalAreaSection`, `ProposalFilterTabs`, `ProposalFooter`).

**10. Lessons.** "Preview, then apply" is more than UX: it is what lets you ship AI features without trusting the model. The cheapest time to define the op vocabulary was before the second AI feature existed.

---

### 3.3 PR2: Trip preferences, stepper form, AI trip generation (#25, merged 3 Nov into the PR1 branch; on `main` via #24 on 7 Nov)

**Commits:** `da84906`…`2a5341f` (12). **Migration:** `d8e9f0a1b2c3` (down `c7d8e9f0a1b2`).

**1. Architecture.**
- *Backend:* `models/trip_preferences_model.py` (`TripPreferences`, one row per trip: `trip_type`, `group_size`, `vibes` JSON, `budget_tier`, `pace`, `interests` JSON, `transport`), `services/trip_preferences_service.py` (`get_preferences`, `upsert_preferences`), `routes/preferences_routes.py` (`GET` for all roles, `PUT` admin/editor), `services/trip_generation_service.py` (`generate_trip_plan`).
- *Frontend:* `components/Stepper.tsx`, `features/trips/components/steps/*`, `useTripForm.ts` (one yup schema per step via `makeResolver(() => schema)`), `splitFormValues` (separates trip fields from preferences), `preferencesApiSlice.ts`.
- Generation today is a task handler: `ai_tasks/handlers/generate_trip.py` calls `generate_trip_plan(itinerary_id, progress=...)`.

**2. Data flow.**
```
Add Trip (stepper) → POST /itineraries → PUT /itineraries/<id>/preferences
   → (optional "Create & generate") POST /itineraries/<id>/ai-tasks/generate_trip   (202)
   → task runs: read preferences → prompt → AI JSON → per-entity validators → ≤60 create ops
   → ready proposal → ProposalReviewModal → accept → one transaction
```
`generate_trip_plan` caps accommodations at 2, reports "Looking up places" progress while geocoding, and calls `release_connection()` before the slow AI call.

**3. Database.** New `trip_preferences` table; `itinerary_id` is `UNIQUE` + indexed with `ON DELETE CASCADE`; enums declared inline as MySQL ENUMs (`triptype`, `budgettier`, `trippace`); audit columns. A separate table instead of columns on `itineraries`.

**4. Decisions.**
- **[Confirmed, PR guide]** Own table so the trip `PATCH` route cannot accept preference fields; cost is one extra query. `EDITABLE_FIELDS` in the model is the whitelist.
- **[Confirmed, roadmap note]** "Who's going" is trip type + headcount only (no per-person profiles).
- **[Confirmed, PR guide]** Generation reuses the shared change-set ops, so the output opens in the same review UI.

**5. Trade-offs.** `vibes`/`interests` as JSON arrays are flexible but unqueryable. `group_size`/`trip_type` can drift from the trip's real member count **[Inference]**. `upsert_preferences` is get-then-insert; the unique index prevents duplicates but two simultaneous first saves would raise an unhandled `IntegrityError` **[Inference]**.

**6. Performance.** One AI call per generation; the cost driver is Places lookups (one per event/stay/wishlist idea), now bounded by the 60-op cap and by task rate limits.

**7. Security.** Whitelisted fields, admin/editor writes, `ai_generation_limit` (10/hour signed-in, 3/hour anonymous) on generation.

**8. Code quality.** Step-per-file form with one schema per step keeps each file small; trade-off is a form spread over a folder (acknowledged in the PR guide). Tests: preferences routes (7), trip form and schema Vitest suites.

**9. UI/UX.** `Stepper` is an ordered list with `aria-label="Progress"`, `aria-current="step"`, completed steps clickable; server validation errors jump the user back to step 0 and attach to fields (`showServerErrors` in `useTripForm`). Edit mode reuses the same form as a single page (`variant="single"`).

**10. Lessons.** Per-step validation with a union schema on the review step is a clean pattern for wizards. A save-then-generate flow is two network round trips; queueing the generation as a task (later) fixed the long-spinner problem.

---
### 3.4 PR8: Flights (#15 merged 7 Nov; reworked and extended by #33, merged 10 Nov)

**Key commits:** `426b4f0` "updated flights feature to include search and a simpler create form" (7 Nov), `afe13e8` "Link expenses to flights and allow one expense per item" (7 Nov). **Migrations:** `f1e2d3c4b5a6` (flights + airports), `a7b8c9d0e1f2` (flight price → expenses; ships with #17).

**1. Architecture.**
- *Models:* `Airport` (`models/airport_model.py`, deduped by IATA code, seeded from the `airportsdata` package via `services/airport_directory.py`) and `Flight` (`models/flight_model.py`): `airline` (3 chars), `flight_number` (5), `departure_airport_id`/`arrival_airport_id` FKs with `RESTRICT`, timezone-aware `depart_at`/`arrive_at`, `luggage`/`extras` JSON, `notes`. Only `notes` is updatable after creation.
- *Providers* (`services/flight_providers/`): `FlightApiProvider` (SerpApi `google_flights`, route search) and `FlightNumberProvider` (OAG, lookup by flight number and date). Results are frozen dataclasses `FlightJourney`/`FlightOffer` and support multi-leg journeys. Two factories list provider classes *in the order to try them*.
- *Service:* `services/flight_service.py` (`_search_with_providers`, `create_flight`, `_save_offer`, `stage_journey_expense`) and `flight_context.py` (the windows used by AI planning).
- *Frontend:* `features/flights/*` (search forms, offer cards, journey add flow) plus flight cards in the itinerary.

**2. Data flow.**
```
Search by route / flight number → _search_with_providers (try providers in order; cache 24h, key "flight_search:v3:…")
   → client picks an offer → POST create → server RE-RUNS the search and matches the chosen leg codes
   → _save_offer per leg (idempotent: find by itinerary + airline + number + depart_at)
   → stage_journey_expense (new first leg with a price + a user id → one expense) → single commit
```
Flights then feed AI planning: `flight_context.py` builds a `FlightWindow` per flight (3 h before departure to 2 h after arrival) that `EventValidator` uses to reject AI events that overlap a flight; generation prompts also include the flights.

**3. Database and migrations.** `f1e2d3c4b5a6` creates `airports` and `flights`. `a7b8c9d0e1f2` is the interesting one: it **backfills each flight's `price_gbp` into an `expenses` row linked by `flight_id`, then drops `flights.price_gbp`**; its downgrade restores the column from the expense. It is covered by `tests/unit/migrations` (8 tests across the chain). Making the migrations MySQL-compatible was a separate commit (`9918f51`, 10 Nov).

**4. Decisions.**
- **[Confirmed]** The plan document said "manual entry". The code pivoted to *search* in `426b4f0` (7 Nov, inside #15) and extended to multi-leg journeys and flight-number lookup in #33. **I could not find a written reason**; the likely one is that manual entry of airline/number/airports/times is slow and error-prone **[Inference]**.
- **[Confirmed]** Providers are tried in order with fallback and `FlightSearchUnavailableError` when all fail (code in `_search_with_providers`).
- **[Confirmed in code]** `create_flight` does not trust the client's offer payload: it re-searches and matches by leg codes. This is a deliberate trust boundary.
- **[Confirmed in code]** Money lives in expenses, not on the flight (the `a7b8c9d0e1f2` migration); only the first leg of a *new* journey creates an expense so a retried save cannot double-charge.
- **[Confirmed]** Expenses got unique FKs (`event_id`, `accommodation_id`, `flight_id`), i.e. at most one expense per item (`afe13e8`).

**5. Trade-offs.**
- Search results are cached for 24 hours, so a user can see a price that is up to a day old. For a planning tool that is acceptable; for a booking tool it would not be.
- The cache key is versioned (`v3`) because the cached shape changed; the cached object is pickled by the cache backend **[Inference: Flask-Caching RedisCache pickles by default]**, so a shape change without a key bump would break reads. The bump is a manual convention that nothing enforces.
- Re-running the search at create time costs an extra provider call (mitigated by the cache) in exchange for not trusting client data.
- Immutable flights (only `notes` editable) are simple and avoid a whole class of edit-validation problems, but changing a flight means delete and re-add.

**6. Performance.** Provider calls are the cost: the cache, a rate limit on the two search routes (`10 per minute;100 per day`, keyed by user or IP, in `routes/flight_routes.py`), and early return from the first provider that answers. Flights are small rows; the airport table is deduped and read-mostly.

**7. Security.** Provider API keys are server-side only; the server re-derives the flight from a search rather than persisting client JSON; routes use the normal itinerary access decorators and role checks (viewers cannot create). `RESTRICT` on airport FKs prevents deleting an airport that a flight uses.

**8. Code quality.** The provider ABCs, frozen dataclasses and two factories are the cleanest example of the project's "add a class and a registry entry" rule outside the AI code. 97 flight-related tests. Weakness: the 24-hour cache and the pickled shape are implicit contracts.

**9. UI/UX.** Search → pick → add replaces a long manual form; multi-leg itineraries show as one journey; flights appear in the day timeline and the AI will not schedule events on top of them.

**10. Lessons.** Money should live in exactly one table (the migration was the cost of learning that late). When a third-party response is cached, version the key. Pivoting from manual entry to search was a bigger feature than planned and made PR8 the longest-lived branch.

---

### 3.5 PR9: Live co-editing (#16, merged 7 Nov)

**Migration:** none. **Tests:** 33 backend (`tests/unit/realtime`).

**1. Architecture.**
- *Server (`src/realtime/`):* `change_tracker.py` (SQLAlchemy event hooks), `emit.py`, `rooms.py` (`trip:<id>`, `user:<id>`), `access.py` (`resolve_trip_role`), `handlers.py` (Socket.IO events), `presence.py` and `connections.py` (Redis stores).
- *Client:* `features/realtime/socket.ts`, `useTripRealtime.ts`, `entityTags.ts`, `useRemoteChangeWarning.ts`, presence avatars and per-day viewer indicators.
- *Wiring:* `socketio` is created in `src/__init__.py` with `async_mode="threading"`, websocket-only transport, and the Redis `message_queue` from `STORAGE_URI`.

**2. Data flow (the part worth drawing in an interview).**
```
any request flushes models ──► after_flush: for each dirty/new/deleted tracked row, record
                               (trip_id → {entity names}) in session.info
commit succeeds ─────────────► after_commit: emit "trip:changed" {trip_id, entities, by_user_id} to room trip:<id>
rollback ────────────────────► after_rollback: discard the collected set
client receives ─────────────► ignore if by_user_id == me; otherwise invalidate RTK Query tags for those entities
```
`register_tracked_model(...)` is the extension point; models not registered are invisible to the system. The payload contains **entity names only**, no row data.

**3. Database.** None: change detection is purely in-process. Presence is a Redis hash with a 60 s TTL, refreshed by a 20 s client heartbeat; connection tracking is a second Redis structure (used later to decide whether to send a web push for an AI task).

**4. Decisions.**
- **[Confirmed in code/comments]** Collect on `after_flush`, emit on `after_commit`, discard on `after_rollback`, so clients never hear about changes that did not commit.
- **[Confirmed in code]** Dirty objects are filtered with `is_modified(include_collections=False)` so touching a relationship does not generate noise.
- **[Confirmed in code]** Socket auth mirrors HTTP auth: session cookie, or `auth.access_code` for anonymous trips; `resolve_trip_role` implements the same rules as `itinerary_access_required`.
- **[Confirmed in code]** Last-write-wins, refetch-only: the client invalidates cache tags rather than applying diffs. `useRemoteChangeWarning` warns a user who has an open edit form on something that just changed remotely.

**5. Trade-offs.**
- *Refetch over diffs* means no operational-transform/CRDT complexity and no leakage of row data over the socket, at the price of N clients refetching on every save and no merge of concurrent edits to the same row (last write silently wins).
- *Entity-level, not row-level* events: a change to one event invalidates all event queries for that trip.
- *Threading mode* avoids the gevent/gRPC conflict but each websocket holds a thread **[Inference]**, so the 100-thread budget is shared between REST and sockets on an instance.

**6. Performance and scalability.** The Redis message queue lets multiple instances broadcast to each other's sockets, so the design scales out in principle; I did not see a load test, and I did not measure thread exhaustion. The per-commit hook adds a small constant cost to every request even for trips with nobody connected.

**7. Security.** Rooms are joined only after `resolve_trip_role` succeeds; payloads carry no data, so a leaked event reveals only that a trip changed; anonymous access codes are compared the same way as over HTTP. The AI task notifier later reuses `user:<id>` rooms and deliberately omits ops from the payload.

**8. Code quality.** The tracker is ~one file with one extension point and is tested for commit/rollback/filtering behaviour. Weakness: `Presence`/connection stores fall back to in-process memory when Redis is not configured, so behaviour differs between local dev and production **[Inference from the store implementations]**.

**9. UI/UX.** Avatars show who is on the trip and which day they are viewing; remote changes appear without a reload; the warning avoids silent overwrites of an open form. Own changes are ignored via `by_user_id` to avoid refetch loops.

**10. Lessons.** Broadcasting "something changed" and letting REST do the reading kept authorization in one place. The extension point (`register_tracked_model`) paid off immediately when expenses, flights, AI tasks and templates were added, and again in the calendar-sync work (§3.13), which subscribes to the same tracker.

---

### 3.6 PR5: Budget and expenses (#17, merged 8 Nov)

**Migrations:** `d1e2f3a4b5c6` (expenses, shares), `a7b8c9d0e1f2` (see §3.4). `d1e2f3a4b5c6` was **edited in place on 7 Nov (`afe13e8`) while the PR was open**; that is fine pre-merge but would be dangerous after (see §4.8).

**1. Architecture.**
- *Models* (`models/expense_model.py`): `Expense` (`amount` `Numeric(12,2)`, `currency`, `amount_gbp`, `fx_rate`, `paid_by_id`, optional unique `event_id`/`accommodation_id`/`flight_id`) and `ExpenseShare` (per-user share). `Itinerary.budget_amount_gbp` came from PR0.
- *Service* (`services/expense_service.py`): `to_money` (ROUND_HALF_UP), split calculation in **whole pence** with the remainder assigned to the payer, `compute_net_balances`, `simplify_debts`, plus `stage_*`/public wrappers. Settlements are modelled as a separate `settlement` entity in the change set.
- *Change set:* `expense` and `settlement` appliers, `ExpenseValidator`/`SettlementValidator` in `ai_entities` (AI may create expenses and settlements).
- *Frontend:* `features/expenses/*` (Budget tab, expense form, balances, settle-up), `entityTags` registration for live updates.

**2. Data flow.** Create expense → schema validates → `stage_create_expense` computes shares → flush → commit → `trip:changed {expenses}` → other members refetch. Balances are computed on read from expenses and shares (nothing is stored as "owed"), by summing paid minus owed per user, then `simplify_debts` produces suggested settlements.

**3. Database.** The three `expenses` link FKs are **unique**, which enforces "at most one expense per event/accommodation/flight" in the database rather than in code (`afe13e8`). `currency`, `amount_gbp` and `fx_rate` columns existed from the start but were GBP-only until PR6 (§3.8); this avoided a second migration on the same table.

**4. Decisions.**
- **[Confirmed in code]** Money is `Decimal` end to end and rounded with explicit `ROUND_HALF_UP`; shares are integers of pence so they always sum to the total.
- **[Confirmed in code]** `simplify_debts` is a **greedy** matcher of largest debtor to largest creditor. It is not the minimal-transaction solution (that problem is NP-hard in general), and I would say so if asked.
- **[Confirmed]** Expenses linked to an item (`afe13e8`) so a flight, stay or event can carry its cost without a separate "price" column on each.

**5. Trade-offs.** Computing balances on read is always consistent and simple, but O(expenses) per request. Whole-pence splitting is exact but gives the payer the leftover pence. The one-expense-per-item rule keeps things simple and blocks "split a hotel over two payers" (users must create a standalone expense). The item FKs (`event_id`, `accommodation_id`, `flight_id`) are `ON DELETE SET NULL`, so deleting an event keeps its expense but detaches it from the item, which preserves money history at the cost of orphaned labels.

**6. Performance.** Per-trip row counts are small; balances are computed in Python after one query (watch for N+1 on shares). Fine at this scale.

**7. Security.** Authorization before modification: members only; non-admins may only create/modify expenses they paid (`_require_self_unless_admin` in the applier); settlements validated against members.

**8. Code quality.** 63 expense tests, including the pence-remainder cases. Honest weaknesses: (a) `Expense.paid_by_id` and `ExpenseShare.user_id` use `ondelete=CASCADE`, so **deleting a user deletes their expenses and shares and silently changes everyone else's balances** (a soft-delete or `RESTRICT` plus anonymisation would be safer); (b) `ExpenseShare` has no `AuditMixin`; (c) this PR's code still contains list comprehensions that the later house rule forbids; (d) the budget schema uses a Float field for a `Numeric` column.

**9. UI/UX.** One Budget tab for totals, who owes whom and settle-up; the AI can suggest and apply expenses through the same review modal.

**10. Lessons.** Design for the final shape of money columns early (`currency`, `amount_gbp`, `fx_rate` up front saved a migration). Prefer database uniqueness over "we check in the service". And decide what a user deletion means for financial history before writing the FKs.

---

### 3.7 Background AI tasks (#32, merged 9 Nov; not in your table, but load-bearing)

**Migration:** `b4c5d6e7f8a9` (`ai_tasks`). **Tests:** 124 in `tests/unit/ai_tasks` (the largest suite of the fortnight). Source plan: `_plans/ai_tasks_gcp_runbook.md`.

**Why it exists.** **[Confirmed, PR title and memory note]** The original AI preview routes were synchronous; long generations tied up request threads and spinners. #32 moved Fill-day, Optimise-day, Generate-trip and Packing generation to background tasks. **It removed the synchronous preview routes and `changes/apply`** that PR3, PR4 and PR7 had been built on, which is why those PRs had to be rebuilt or abandoned.

**1. Architecture.**
- `models/ai_task_model.py`: `AiTask` (`type`, `status`, `params`, `result_ops`, `progress`, `attempts`, lease fields, `expires_at`, creator).
- `ai_tasks/handler.py` + `registry.py`: `AiTaskHandler` ABC (`task_type`, params schema, `conflict_scope`, `run`) with `@register`. Handlers: `fill_day`, `generate_trip`, `generate_packing`, `optimise_day`. `edit_trip` (PR4) stores proposals through `create_proposal` and has **no handler** (see below).
- `ai_tasks/runner.py` `TaskRunner`: claim, lease, heartbeat, retry. `ai_tasks/dispatchers/`: `cloud_tasks` (PROD), `thread` (dev), `inline` (tests).
- `routes/internal_task_routes.py` + `middleware/cloud_tasks_auth.py`: `POST /api/internal/ai-tasks/<id>/run` guarded by `cloud_tasks_only`.
- `services/ai_task_service.py`: `enqueue`, `get`, `list`, `accept`, `reject`, `cancel`, `create_proposal`; `ai_tasks/snapshots.py` (staleness); `ai_tasks/notifier.py` (`TaskNotifier`).
- *Frontend:* `features/aiTasks/*`: RTK Query slice, `realtime.ts`, `hooks.ts`, `dismissedProposals.ts`, `ProposalReviewModal`.

**2. Data flow.**
```
POST /itineraries/<id>/ai-tasks/<type>  ──► enqueue(): SELECT … FOR UPDATE on the itinerary row,
      check conflict scope + MAX_ACTIVE_TASKS=3, insert QUEUED, dispatch  ──► 202
Cloud Tasks ──OIDC POST──► /api/internal/ai-tasks/<id>/run
      TaskRunner.claim: UPDATE … SET status=RUNNING WHERE status=QUEUED (and lease expired)  ← only one winner
      handler.run → ops (release_connection before the slow AI call; heartbeat renews the 5-min lease)
      snapshots.capture/attach_bases → result_ops with `base` per update/delete op → status READY (or EMPTY / FAILED)
TaskNotifier: socket "ai_task:changed" to user room (or trip room if anonymous) + stored notification + web push if not connected
user opens proposal: GET task (ops fetched over REST, so access is checked there) → find_stale
accept: UPDATE … WHERE status=READY (claim) → apply_change_set(commit=False…) → ACCEPTED, one transaction
```

**3. Database.** One `ai_tasks` table with status enum values `queued/running/ready/accepted/rejected/failed/cancelled/expired/empty`. Because `type` is a validated string and params/ops are JSON, **adding a task type needs no migration**. `PROPOSAL_LIFETIME` = 7 days, `FINISHED_RETENTION` = 30 days.

**4. Decisions (all visible in code or the runbook).**
- *The database is the coordinator.* Claims are conditional `UPDATE`s whose rowcount decides the winner; this makes Cloud Tasks' at-least-once delivery safe and makes double-accept impossible.
- *Retry only `AIProviderError`* (`max_attempts=3`); validation errors are permanent.
- *Lease + heartbeat (5 min)* so a crashed worker's task becomes claimable again.
- *Authenticated internal route:* `cloud_tasks_only` verifies the OIDC token and compares the service-account email with `compare_digest`.
- *Per-handler conflict scope* (e.g. two Fill-day tasks for the same day cannot be queued) and a global cap of 3 active tasks per user.
- *Staleness model:* `snapshots.capture` records `updated_at` for every update/delete target; at review `find_stale` classifies CHANGED (still applies, flagged) versus DELETED (skipped).
- *Notifications carry no ops;* the client fetches proposal content over REST.
- *Dispatcher abstraction* (Cloud Tasks / thread / inline) so the same runner is used locally and in tests. This was later generalised for calendar jobs.

**5. Trade-offs.**
- *Polling plus sockets:* the client polls every 4 s while a task is active and also listens on the socket (`ai_task:changed`). Simple and resilient; wasteful when the socket works.
- *Housekeeping on read:* expiry/cleanup `UPDATE`s run inside `get`/`list`, so **GET requests have write side effects** (and with 4 s polling they run often). It avoids a scheduler, but it is a known smell.
- *`FOR UPDATE` on the itinerary* serialises enqueues per trip; correct, small contention.
- *Staleness by `updated_at`* is cheap but coarse: it cannot tell what changed, only that something did.

**6. Performance and scalability.** AI latency is moved off request threads and off the DB connection (`release_connection`). The 3-active-task cap and 10/hour rate limits bound provider spend. The `ai_tasks` table is only touched by id or by (itinerary, user), so no hot index issues are visible.

**7. Security.** Internal route is OIDC-verified; tasks are scoped to their creator (another user's task id looks like "not found"); **role is re-checked at accept time** using the accepting user's current role (so a user demoted to viewer after queuing cannot apply); the socket payload has no ops; anonymous trips notify the trip room because there is no user.

**8. Code quality.** Strongest part of the codebase structurally: small handlers, a registry, an injected dispatcher, and 124 tests that run the whole lifecycle inline. Known debt: (a) `edit_trip` is created by `create_proposal` with no registered handler, so any code path that calls `get_handler(task.type)` on it (re-run, for example) would raise; (b) the Groq token constant `MAX_COMPLETION_TOKENS = 8192000` (from `a93ad60`) looks wrong by orders of magnitude **[Inference]**; (c) GET side effects.

**9. UI/UX.** The user can keep editing while the AI works; a toast and (if offline) web push announce a ready proposal; dismissed proposals are remembered per session (`dismissedProposals.ts` in `sessionStorage`); stale items are flagged in the review list.

**10. Lessons.** Making the database the single arbiter of "who runs this" removed a whole family of race conditions. The cost was a large PR that **changed the contract under three in-flight PRs**, the biggest process lesson of the fortnight (§4.10).

---

### 3.8 PR6: Currency (#20 closed → rebuilt as #34, merged 11 Nov)

**Migration:** `e2f3a4b5c6d7` (`exchange_rates`, down: `b4c5d6e7f8a9`).

**1. Architecture.** `services/fx_provider.py` (Frankfurter/ECB client), `services/fx_service.py`, `utils/currency.py`, `models` for `ExchangeRate`, `routes/fx_routes.py` (`/api/fx/rates`). Expenses already had `currency`/`amount_gbp`/`fx_rate` columns (§3.6). Frontend `features/currency/*` and the expense form's currency picker.

**2. Data flow.** User enters an amount in EUR → expense create → `fx_service` looks up the **rate for the spend date** (table first, provider on miss) → stores `amount` (original), `fx_rate`, `amount_gbp` → balances and budget use `amount_gbp`. Weekends and holidays fall back to the previous business day. `/api/fx/rates` is cached for a day with a stale fallback if the provider is down.

**3. Database.** `exchange_rates` has a composite primary key `(date, base, quote)`, so a rate is stored once and reused by every trip. Inserts race-safely using a `begin_nested` savepoint: if two requests insert the same day, the loser rolls back only the savepoint and reads the winner's row.

**4. Decisions.**
- **[Confirmed in code]** `FxUnavailableError` (HTTP 503) is raised when no rate can be obtained. **A wrong or guessed rate is never stored**; the user is told to retry.
- **[Confirmed in code and memory note]** v2 dropped the original design (`User.home_currency`, a `useMoney` hook converting for display) in favour of: expenses are *always* stored in GBP plus the original, and the form remembers the last-used currency in `localStorage`. There is **no `home_currency` on `main`**; the PR guide is stale on this.
- **[Inference]** Why v1 was dropped: it touched many components (every money display) and lived on the stacked branch chain; I did not find a written reason.

**5. Trade-offs.** Historical rate at spend date is the accounting-correct choice but means rates are fetched per distinct date. GBP as the only base currency is simple but makes the product UK-centric. ECB data is end-of-day reference rates, not what a card would charge.

**6. Performance.** One provider call per new (date, currency) pair, then DB-only. Daily cache on the list endpoint.

**7. Security.** No secrets in the client (public API, no key); amounts validated as `Numeric(12,2)` via Marshmallow; provider failures cannot corrupt data because of the 503 rule.

**8. Code quality.** 21 FX tests (fallback days, savepoint race, unavailable provider). Weakness: the savepoint race path is the kind of branch that is hard to prove under real concurrency; it is unit-tested, not stress-tested.

**9. UI/UX.** Pick a currency per expense; the UI shows the original amount and its GBP equivalent; the last currency used is remembered.

**10. Lessons.** Store the original *and* the converted value *and* the rate: you can always re-derive what happened. Refusing to guess (503) is a product decision, not just an error path.

---

### 3.9 PR4: Natural-language trip editing (#19 closed → rebuilt as #35, merged 11 Nov)

**Migration:** none. **Tests:** 47 (`tests/unit/trip_edit`, plus route and entity tests).

**1. Architecture.**
- `services/trip_edit/registry.py` (which entities and fields the AI may touch), `parser.py` (model output → ops), `prompt.py`; `services/trip_editing_service.py` `edit_trip_with_ai`; `ai_entities/` describers (what the model sees) and `EntityValidator`s (what it may change); `ai_task_service.create_proposal` stores the result as a ready `AiTask` of type `edit_trip` (no handler; the call is synchronous, only the proposal storage reuses the task table).
- *Frontend:* `features/ai/components/EditTripDrawer.tsx` (chat-style drawer, hidden for viewers), reusing `ProposalReviewModal`.

**2. Data flow.**
```
user instruction (+ up to 10 prior messages, sent by the client) → POST (rate limit 10/min)
 → snapshot the trip as text (describers) → release_connection() → AI call
 → parser: JSON ops → keep only the FIRST op per entity, drop invalid ops (logged), cap at 60
 → EntityValidator.validate_create/validate_edit (ids must exist, times local→UTC, places resolved, flight overlap)
 → create_proposal → same review/accept path as every other AI feature
```

**3. Database.** None.

**4. Decisions.**
- **[Confirmed in code]** *The AI sees a text snapshot taken before the call*, and the DB connection is released during the call.
- **[Confirmed in code]** *Prompt-injection posture:* user text is wrapped in `<<< >>>` delimiters with an instruction that it is data, not instructions. This lowers risk but is **not a guarantee**; the real defence is that nothing is applied without review and the applier re-authorises.
- **[Confirmed in code]** *Stateless history:* the client sends prior turns (max 10); the server stores no conversation.
- **[Confirmed in code]** *One op per entity:* conflicting multiple edits to the same row are collapsed (first wins).
- **[Confirmed in code]** Entities are validated by `EntityValidator` subclasses (`kinds`, `fields`, `create_required`, `uses_members`, `is_available(requester)`), registered by factory: trip, event, accommodation, packing item, wishlist, wishlist item, expense, settlement.
- **[Confirmed in code]** `PlaceResolver` reuses a saved place before calling Google Places; `EventValidator` converts local wall-clock to UTC with `trip_local_to_utc` and rejects flight overlaps.

**5. Trade-offs.**
- *Silently dropping invalid ops* (with a log warning) keeps the review list clean but the user never learns that part of their request was discarded. A surfaced "N changes were dropped" would be more honest.
- *Stateless history* is simple and scales; it is trivially forgeable by the client, which is fine only because history is just context, never authority.
- *Synchronous call, not a task:* simpler UX and code, but one slow provider ties up a request thread (mitigated by the rate limit and `release_connection`).

**6. Performance.** One AI call per instruction; Places lookups bounded by op cap and the saved-place reuse.

**7. Security.** Viewers are blocked (route role check, drawer hidden); 10/min rate limit; all model output goes through validators then through the schema/applier path with the accepting user's role; ids the model returns are checked against the trip.

**8. Code quality.** The validator/describer split keeps prompt text out of business rules. 53 `ai_entities` tests plus 47 edit tests. Weakness: `edit_trip` is a `AiTask` without a handler (§3.7 debt); validators duplicate some field lists that also exist in Marshmallow schemas **[Inference]**.

**9. UI/UX.** Type "move dinner to 8pm and add a museum on day 2", get a reviewable list; the same modal is used everywhere so behaviour is predictable.

**10. Lessons.** Treat the model as an untrusted client with a good vocabulary: validate, convert, cap, and re-authorise. A rebuild on fresh `main` (v2) took less effort than rebasing v1 over the #32 contract change.

---

### 3.10 PR7a/b: AI cost estimates (#21, #26: closed, **not on `main`**)

**Migration (branch only):** `04bf52d2d617` (down: `e2f3a4b5c6d7`).

**What exists.** On `feat/pr7a-cost-estimates`: columns `estimated_cost_gbp` `Numeric(12,2)` and `price_tier` `SmallInteger` on events, accommodations and wishlist items; `schemas/cost_estimate_fields.py`; `POST /api/ai/estimate-costs/<id>/preview`. On `feat/pr7b-cost-ui`: `features/estimates/*` and `features/expenses/planned.ts` ("planned" = per-person estimate × headcount).

**Why it is stale.** **[Confirmed]** The preview route is built on the synchronous preview routes that #32 removed. To land it, it would have to be rebuilt as an `AiTaskHandler` returning update ops.

**Engineering observations (on unmerged code, so treat as review notes, not shipped behaviour).**
- `cost_estimate_fields.py` uses a Float field against a `Numeric` column (the same impedance mismatch as `budget_amount_gbp`), so floats would round-trip into decimals.
- `planned.ts` multiplies a per-person estimate by headcount; for accommodation priced per room that is questionable **[Inference]**.
- Putting estimates on three tables duplicates columns; a separate `cost_estimates` table or a single polymorphic link would avoid three migrations' worth of columns but complicates queries.

**Lessons.** Not every PR is worth rebasing. These were closed on purpose; the migration revision they own would need re-chaining on top of `c3d4e5f6a7b8`.

---

### 3.11 PR10: Public trip templates (#23 closed → rebuilt as #38, #39, #40, merged 12 Nov)

**Migration:** `c3d4e5f6a7b8` (`trip_templates`, down: `e2f3a4b5c6d7`; it is the head of the chain on `main`). **Tests:** 46.

**1. Architecture.**
- `models/trip_template_model.py` `TripTemplate`: `slug` (unique), `title`, region enum, `is_public`, `clone_count`, `ops` JSON, nullable **unique FK `itinerary_id` with `SET NULL`**. Not an `AuditMixin` model (own `created_at`/`updated_at`).
- `services/template_snapshot_service.py` (`build_snapshot_ops`, `TripSpan`), `template_clone_service.py` (`clone_template`, `materialise_ops`), `template_service.py` (publish, unpublish, list, pins, detail), `template_seed_service.py`, `template_serializers.py`, `schemas/trip_template_schema.py` (`TemplateOpsSchema`, `PremadeTemplateSchema`), `routes/template_routes.py`.
- Data: `scripts/data/premade_templates.json` (13 templates), tested by `test_premade_templates_data`.
- *Frontend:* `features/templates/*`: list with region toggles and a Google Maps pins view (`@vis.gl/react-google-maps`), `TemplateDetail`, `CloneTemplate` page (StateGate + demo-user guard), `PublishTemplateModal`; travel-guide pages under `/destinations` (from #38/#40, replacing a `/blog` route).

**2. Data flow.**
```
PUBLISH: admin → build_snapshot_ops(trip): events → day_offset/end_day_offset + local start_time/end_time text;
         accommodations → offsets; shared packing items + wishlist items only; excludes expenses, members, flights;
         drops anything outside the trip span; capped by MAX_TEMPLATE_OPS; normalise_template_ops validates
         → TripTemplate(slug=uuid4().hex, ops) ; republish updates in place; unpublish sets is_public=False
CLONE:   login required; demo users rejected → materialise_ops(start_date): local → UTC via trip_local_to_utc
         → create itinerary + ADMIN membership → apply_change_set(commit=False) → atomic clone_count increment → ONE commit
```

**3. Database.** Ops are stored as JSON "create" ops with *relative* days, so a template has no FK into live rows and survives deletion of the source trip (`SET NULL`). `itinerary_id` is unique so a trip has at most one template.

**4. Decisions.**
- **[Confirmed in code]** Reuse the change-set machinery to materialise a clone instead of writing a second "copy trip" code path.
- **[Confirmed in code]** Snapshot (a copy) rather than live link: the template does not change when the author edits their trip until they republish.
- **[Confirmed in code]** Public GET endpoints are rate limited (60/min); clone 10/min and login-required; serializers expose only public fields (the author username is public by design).
- **[Confirmed in code]** Seeding is an upsert by slug so premade content can be re-run safely.
- **[Inference]** The slug is a `uuid4().hex` to avoid collisions and enumeration of user titles; it is not human-friendly, which hurts SEO for user templates (premade templates use curated slugs).

**5. Trade-offs.** JSON ops are flexible and one-table-simple but not queryable ("templates with a museum"). Snapshots go stale; excluding flights and expenses avoids leaking prices and personal data at the cost of less complete templates. Search is `ILIKE '%term%'` (a leading wildcard, so no index use), fine for hundreds of rows and not for tens of thousands.

**6. Performance.** Clone is one transaction with up to `MAX_TEMPLATE_OPS` creates; `clone_count` is incremented atomically in the same commit (no read-modify-write race). Pagination on lists.

**7. Security.** Publish/unpublish are admin-only; public routes never return members, expenses, or flights; demo users cannot clone; template ops are validated on publish *and* re-validated by the appliers on clone.

**8. Code quality.** Thin routes, pure functions for snapshot and materialise (easy to test), data file validated by a schema test. Weakness: `TripTemplate` and the calendar models do not use `AuditMixin` (a deliberate-looking but undocumented deviation from the project rule **[Inference]**).

**9. UI/UX.** Browse by region or on a map, preview the day-by-day plan, clone onto a chosen start date and land in the new trip; travel guides link into templates for SEO and discovery. Publishing is one modal.

**10. Lessons.** Storing relative offsets plus local wall-clock text, and converting at clone time with the *new* trip's timezone, avoids the whole class of "template shifted by an hour" bugs. Rebuilding on `main` after #32 was quicker than rebasing v1.

---

### 3.12 PR3: Trip builder from a prompt (#28 closed → rebuilt as #36) and AI provider adapters (#37), both merged 11 Nov

**Migration:** none. **Tests:** 16 builder, 26 provider.

**1. Architecture.**
- *Builder:* `POST /api/itineraries/from-prompt` → `services/trip_prompt_service.interpret_trip_prompt` (synchronous AI call → `TripBrief`, a frozen dataclass) → `trip_builder_service` (`_locate_destination` via Places with `place_type=None` → `create_itinerary` → `upsert_preferences` → `enqueue("generate_trip")`). Frontend `features/tripBuilder/components/TripPromptForm.tsx` on `AddTrip`.
- *Providers:* `services/ai_providers/` with `AiProvider` ABC (`is_available`, `generate`), implementations for Gemini, Groq (`openai/gpt-oss-20b`) and Bedrock (Converse API), `AiProviderFactory.PROVIDERS` (order = fallback order), and `generate_with_fallback`.

**2. Data flow.**
```
prompt box → rate limit (ai_generation_limit: 10/h signed-in, 3/h anonymous)
 → interpret_trip_prompt (no destination → ValidationError {"prompt": [...]})
 → defaults for missing fields: start = today+120 days, 7 days
 → locate destination → create trip (+ admin membership) → preferences → enqueue generate_trip → 202
 → the user lands in the empty trip and the plan arrives as a proposal (§3.7)
```
Provider fallback: `generate_with_fallback` returns the first non-empty answer; any provider exception is logged and skipped; a truncated answer raises `AIResponseError`; if every provider fails it raises `AIProviderError`, which the task runner treats as retryable.

**3. Database.** None. A trip created from a prompt is an ordinary trip with preferences.

**4. Decisions.**
- **[Confirmed, memory note]** The original design was a *multi-turn conversation*; it was changed to a **single prompt box that creates an empty trip and queues generation**, so users can keep editing while the AI plans, and a failed interpretation is a single inline error rather than a chat to recover.
- **[Confirmed in code]** Interpretation is a separate small AI call (extract a brief), distinct from generation (long). The brief is a typed frozen dataclass rather than a dict.
- **[Confirmed in code]** AI vendors are adapters behind an ABC and a factory; fallback moved from ad-hoc code in `ai_services.py` into this package (#37).

**5. Trade-offs.** Silent defaults (120 days out, 7 days) make vague prompts work but can surprise the user; the review modal is the safety net. Fallback chains hide outages but **add latency to every request when the primary is down** because there is no circuit breaker. Swallowing exceptions during fallback makes debugging depend on logs.

**6. Performance.** Two AI calls per trip (interpret synchronously, generate in the background); the sync one is short. Provider order puts the cheapest/fastest first **[Inference: order is Gemini → Groq → Bedrock]**.

**7. Security.** Rate limits are stricter for anonymous users (3/h); anonymous trips get an access code stored client-side (`useRememberCreatedTrip`); the prompt is passed as data in the model call; output is validated by the same entity validators.

**8. Code quality.** Clean adapter pattern, frozen dataclass brief, 26 provider tests. Weaknesses: `MAX_COMPLETION_TOKENS = 8192000` for Groq (`a93ad60`) looks like a typo; no circuit breaker; and a React Compiler gotcha recorded in my notes: `useForm().reset()` broke the textarea binding, fixed by `resetField` (jsdom tests did not catch it; it was found in a real browser).

**9. UI/UX.** One text box on the Add Trip page; toast plus inline error; the user is taken straight into the new trip.

**10. Lessons.** Replace a conversational UI with a form when the conversation has no real state. Verify in a real browser; unit tests missed a framework-level binding bug.

---

### 3.13 PR11: Google Calendar sync (#27/#29 closed; rewrite is #41, **open, not on `main`**)

Everything here comes from the branch `feat/google-calendar-sync` (16 commits, +4215/−66, 84 files, **migration `7f3a9c1d5b2e`**, down: `c3d4e5f6a7b8`). I read it from the local worktree (clean at the final check; the frontend `features/googleCalendar` was uncommitted earlier in my research and has since been committed), and I did not run it against real Google. I confirmed `register_change_listener` (in `realtime/change_tracker.py`), `isolate_user_failure` and the job/mapper classes exist on that branch.

**What v1 was and why it was abandoned.** v1 (`feat/pr11-gcal-sync`, migration `3b9c1e5a7d20`) used `dispatch.py` with a 2-worker `ThreadPoolExecutor` and a `run_calendar_sync.py` cron script. It was built on the old stacked-PR base. **[Inference]** I found no written reason for the rewrite beyond the base having moved; the rewrite also replaces the in-process executor with Cloud Tasks-style dispatch generalised from the AI tasks.

**1. Architecture (v2).**
- *Tables:* `calendar_connections` (`user_id` PK, **Fernet-encrypted refresh token**), `trip_calendars` (unique user+itinerary, `sync_token`, `channel_id` unique, `channel_token`, `channel_resource_id`, `channel_expires_at`), `calendar_links` (unique `trip_calendar+entity+entity_id` and `trip_calendar+google_event_id`; `etag`, `synced_updated_at`).
- *Code:* `src/calendar_sync/*`; `CalendarJob` ABC with `PushChangesJob`, `PullCalendarJob`, `BootstrapCalendarJob`, `ReconcileCalendarJob`; dispatchers Cloud Tasks / thread / inline; `EntitySyncMapper` per entity (events creatable and deletable from Google; flights reschedule-only).
- *Hooks into existing code:* `change_tracker` gained `EntityChange` and `register_change_listener`, so calendar push piggybacks on the PR9 commit hook.
- *Routes:* `routes/calendar_routes.py` (OAuth, enable/disable per trip, webhook) and `routes/internal_calendar_routes.py` (job runner and `/api/internal/calendar-sync/scheduled` for Cloud Scheduler).

**2. Data flow.**
```
local save ──commit──► change_tracker → EntityChange listener → PushChangesJob (per user; isolate_user_failure)
Google edit ──► watch-channel webhook (authenticated by channel token) → PullCalendarJob
   → SELECT FOR UPDATE on trip_calendar → incremental list with syncToken
   → per event: begin_nested savepoint; later-edit-wins (Google `updated` vs our `updated_at`); skip echoes via etag
daily Cloud Scheduler → ReconcileCalendarJob; channels renewed within 2 days of expiry
GoogleAuthRevokedError → forget_user (drop tokens, stop syncing)
```

**3. Database.** Link table is the sync ledger: one row per (trip calendar, entity, id) and per Google event id, so duplicates are impossible in either direction. `sync_token` is stored per trip calendar.

**4. Decisions (visible in code).**
- Later-edit-wins with etag echo suppression rather than operational merge; viewers are **one-way** (they receive events, their Google edits are ignored); `enable_trip_route` allows viewers for that reason.
- OAuth `state` is a session token compared with `compare_digest`; the webhook is authenticated by the per-channel token; refresh tokens are encrypted at rest.
- Savepoint per event so one bad event cannot abort a whole pull; per-user failure isolation so one revoked account cannot stop others.

**5. Trade-offs.** Two-way sync is inherently lossy (Google's data model is smaller than ours: no packing items, expenses; flights only reschedulable). Later-edit-wins can drop a legitimate older edit. Webhooks need a public HTTPS endpoint and channel renewal; the daily reconcile is the safety net.

**6. Performance.** Incremental `syncToken` pulls avoid listing whole calendars; push is per user per trip; the `FOR UPDATE` on the trip calendar serialises pulls for one calendar only.

**7. Security.** Encrypted tokens, `compare_digest` on secrets, authenticated webhooks, least-privilege (viewers cannot write to Google or back). Key management for the Fernet key is an operational concern I did not verify.

**8. Code quality.** 114 calendar tests (counted, not run), the `CalendarJob`/`EntitySyncMapper` abstractions follow the house rules. Risks: PR size (84 files) makes it hard to review; `calendar_connections`/`trip_calendars`/`calendar_links` do not use `AuditMixin`.

**9. UI/UX.** A Google Calendar card in Settings (connect/disconnect) and a per-trip toggle (`features/googleCalendar`).

**10. Lessons.** Build sync on the platform you already have (tracker, dispatcher abstraction) rather than a parallel mechanism; v1's separate executor and cron were exactly the kind of parallel mechanism that did not survive. Keep external-integration PRs smaller than 84 files.

---

## 4. Cross-cutting engineering decisions

### 4.1 Atomicity: `stage_*` versus public service functions
Services expose `stage_*` helpers that `flush()` (so ids exist and constraints fire) and never commit, and public functions that wrap them in `commit`/`rollback`. `apply_change_set(..., commit=True)`, `clone_template` (`commit=False` then one commit), `create_flight` + `stage_journey_expense`, and `accept` all rely on this. **Trade-off:** correctness depends on each caller remembering to commit exactly once; there is no unit-of-work object enforcing it. **Where it hurt:** `apply_change_set` once rolled back the session on validation errors and broke a caller (fixed by validating before staging).

### 4.2 The AI is an untrusted client
Layers, in order: prompt delimiters (`<<< >>>`, "data, not instructions"); parse and cap (first op per entity, max 60); `EntityValidator` (ids exist, local→UTC, places resolved, flight overlap, member checks, `is_available(requester)`); Marshmallow schema in the applier; role re-check in the applier at accept time; human review in between. **Honest limit:** prompt delimiters reduce but do not prevent injection, and invalid ops are dropped silently. The architecture does not depend on the prompt behaving.

### 4.3 Time
Store UTC; the trip has a timezone; the AI is shown and asked for **local wall-clock without offset**; code converts (`trip_local_to_utc`, ignoring any model-supplied offset). Templates store relative day offsets plus local time text and convert at clone time with the new trip's timezone. Flights are tz-aware and carry a 3 h/2 h buffer window for planning. **Risk:** DST-gap local times (non-existent or ambiguous hours) depend on how `trip_local_to_utc` resolves them; I did not test that edge.

### 4.4 Money
`Numeric(12,2)` + `Decimal` + explicit `ROUND_HALF_UP`; shares in whole pence with the remainder to the payer; balances computed on read; FX at the spend date with the original amount, rate and GBP value all stored; `FxUnavailableError` rather than guessing. **Gaps:** `Float` fields in two schemas for `Numeric` columns (budget, and in the unmerged cost estimates); user deletion cascades into expenses; greedy (non-minimal) settle-up.

### 4.5 Authorization
- Decorators: `login_required`, `itinerary_access_required` (member role, or for anonymous trips an `X-Itinerary-Access-Code` header treated as ADMIN via `compare_digest`; non-members get 401).
- Roles ADMIN/EDITOR/VIEWER; viewers cannot trigger AI writes; trip-level changes need admin; expense payer changes need self-or-admin.
- Applied in three places that must agree: HTTP decorators, `resolve_trip_role` for sockets, and applier-level checks at accept time. **Risk:** three implementations of one policy can drift; `resolve_trip_role` is documented as mirroring the decorator, and tests exist, but there is no single shared policy function.
- Rate limits keyed by `get_user_or_ip`, scoped per task type; session cookie Secure/HttpOnly/Lax in production.

### 4.6 The database as the coordinator
Conditional `UPDATE … WHERE status=…` claims (runner and accept), `SELECT … FOR UPDATE` on the itinerary row (enqueue) and on the trip calendar (pull), unique constraints as the real invariant (one expense per item, one template per trip, one calendar link per entity and per Google event), savepoints (`begin_nested`) around races (FX rates, per-event pull). This is why Cloud Tasks' at-least-once delivery is safe. **Cost:** logic lives partly in SQL semantics that need MySQL-level tests; the unit tests run on SQLite and so do not prove `FOR UPDATE` behaviour **[Inference: tests use SQLite; `FOR UPDATE` is a no-op there]**.

### 4.7 Redis, caching and process model
One `STORAGE_URI` Redis backs the rate limiter, Flask-Caching, the Socket.IO message queue, and presence/connection stores. One gunicorn worker with 100 threads; `async_mode="threading"` because Gemini's gRPC conflicts with gevent. **Risks:** no explicit SQLAlchemy pool sizing (defaults 5+10 against 100 threads), no `pool_pre_ping`/`pool_recycle` on a hosted MySQL, and in-memory fallbacks that behave differently from Redis per process. `release_connection()` before slow external calls is the mitigation actually used.

### 4.8 Migrations
- **Chain on `main` is linear:** `5d67e955186a` → `c7d8e9f0a1b2` (budget) → `d8e9f0a1b2c3` (preferences) → `f1e2d3c4b5a6` (flights) → `d1e2f3a4b5c6` (expenses/settlements) → `a7b8c9d0e1f2` (flight price → expenses) → `b4c5d6e7f8a9` (ai_tasks) → `e2f3a4b5c6d7` (exchange_rates) → `c3d4e5f6a7b8` (trip_templates). I confirmed each `down_revision` in the files.
- **MySQL-only:** `9918f51` made migrations MySQL-compatible; they are not portable to SQLite (tests build the schema from models instead, with a migration test suite for the data-moving revision). Do not run migrations against the hosted dev database casually (saved note).
- **Data-moving migration done properly:** `a7b8c9d0e1f2` backfills expenses from flight prices, then drops the column, with a tested downgrade.
- **Process risks:** (a) `d1e2f3a4b5c6` was edited in place on 7 Nov while its PR was open, safe only because nobody had applied it; after merge you must add a new revision; (b) the stacked PRs forced hand-re-chaining of `down_revision` (and `04bf52d2d617`/`3b9c1e5a7d20`/`7f3a9c1d5b2e` all had to be re-pointed or abandoned); (c) the Dockerfile runs `flask db upgrade` on container start, which can race if several instances start together **[Inference]**.

### 4.9 Third-party integration pattern
Provider ABC + frozen dataclass result + ordered factory + fallback + cache + typed "all failed" error. Used for AI (`AiProvider`), flights (`FlightApiProvider`/`FlightNumberProvider`), FX (`fx_provider`), and (rewrite) Google. **Common weakness:** no circuit breaker, so a dead first provider costs its timeout on every call; fallback swallows exceptions into logs.

### 4.10 Process: stacked PRs and a moving `main`
- The plan was a dependency chain (PR0 → PR1 → … → PR11), each branch containing the previous ones, merged in order, with merge commits from `main` into branches and in-place migration re-chaining.
- **What went wrong [Confirmed by PR history]:** `main` moved by ~231 commits while branches were open; #32 changed the AI contract; PR3, PR4, PR6, PR10 and PR11 became stale; #19, #20, #23, #28 were closed and rebuilt as v2 on fresh `main` (#35, #34, #38, #36), #21/#26 were abandoned, and #27/#29 became #41. There were also earlier "v2" re-dos in October (#10–#13).
- **What worked:** small logical commits (a saved rule) made the v2 rebuilds quick to re-apply; the registries (`@register`, factories) made new features add files rather than edit shared ones.
- **If I did it again:** merge PR0/PR1 early, land #32 *before* starting PR3/PR4/PR7, and keep each PR cut from `main`, not from the previous PR.

### 4.11 Testing and CI
- **Counts (by grep, not run):** 962 backend test functions (largest areas: ai_tasks 124, flights 97, expenses 63, ai_entities 53, trip_edit 47, templates 46, realtime 33, ai providers 26, FX 21, trip builder 16, migration 8); 219 Vitest tests; 33 Playwright tests across 7 specs.
- **CI actually runs:** `pytest`, `eslint`, and `tsc -b && vite build`. It does **not** run Vitest, Playwright, or ruff. So 219 + 33 frontend tests and the style rules in `CLAUDE.md` are not enforced by CI.
- **Backend tests use SQLite and inline dispatchers**, which keeps them fast but cannot prove MySQL row locking or the Cloud Tasks path (the runbook documents manual verification).
- **Real-browser gaps:** two bugs were found only in a browser (React Compiler + `reset()`; the Maps key rejecting `127.0.0.1`).

---

## 5. Key engineering lessons

1. **Make the risky thing reviewable, then everything else gets cheap.** Ops + preview + atomic apply let five AI features share one safety story.
2. **Decide the transaction boundary before the features.** `stage_*` was a PR0 investment that paid out in six later features.
3. **A database row is a perfectly good coordinator.** Conditional UPDATEs and unique constraints replaced a queue library and a lock service.
4. **Store the raw fact and the derived fact.** Original amount + rate + GBP; local wall-clock text + UTC; template offsets + materialised dates.
5. **Broadcast "what changed", never "the data".** Keeps authorization in one layer.
6. **Version the contracts you cache or persist** (`flight_search:v3:`, ops JSON). Every unversioned shape is a future migration.
7. **Stacked PRs are a bet that `main` will sit still.** It did not; platform work (#32) should land first.
8. **Don't rebase what you can rebuild.** v2 branches took less time than conflict resolution would have.
9. **Test in a real browser for framework-level behaviour.** jsdom hid a binding bug.
10. **Say what you don't guarantee.** Prompt delimiters, greedy settle-up, last-write-wins, GET side effects: each is fine if named and wrong if hidden.

---

## 6. Improvement opportunities

Ordered by risk-reduction per effort. "Evidence" points to where the issue was observed.

| # | Improvement | Evidence | Effort |
|---|---|---|---|
| 1 | Run Vitest, Playwright (smoke) and `ruff` in CI | `.github/workflows/ci.yml` runs only pytest, eslint, build; `ruff` reports 155 findings on `src/` | S |
| 2 | Fix Groq `MAX_COMPLETION_TOKENS = 8192000` | `src/services/ai_providers/groq.py:13` | XS |
| 3 | Stop deleting financial history with the user: `RESTRICT`/anonymise instead of `CASCADE` on `Expense.paid_by_id` and `ExpenseShare.user_id` | `models/expense_model.py` | M (migration + product decision) |
| 4 | Add a circuit breaker/cooldown to provider fallback (AI and flights) | `generate_with_fallback`, `_search_with_providers` | M |
| 5 | Set explicit SQLAlchemy pool size, `pool_pre_ping`, `pool_recycle`; load-test sockets + REST on one worker | `src/__init__.py` has no pool config | S |
| 6 | Move AI housekeeping `UPDATE`s off `GET` (scheduled job or lazy-on-write) | `ai_task_service.get/list` | M |
| 7 | Give `edit_trip` a registered handler or an explicit "no handler" type so `get_handler` cannot raise | `ai_tasks/registry.py`, `create_proposal` | S |
| 8 | Tell the user when AI ops were dropped (surface a count in the proposal) | `trip_edit/parser.py` | S |
| 9 | Use `Decimal` fields for money in schemas (budget, any future estimates) | `budget_amount_gbp` schema | S |
| 10 | Rebuild cost estimates as an `AiTaskHandler`; decide per-room accommodation modelling first | #21/#26 | L |
| 11 | Land and trim #41 (84 files): split OAuth/connection, pull, push into reviewable PRs; verify the Fernet key handling | PR #41 | M |
| 12 | Single shared access-policy function used by HTTP, sockets and appliers | §4.5 | M |
| 13 | Guard `flask db upgrade` against concurrent starts (run as a release step) | Dockerfile start script | S |
| 14 | MySQL integration tests for `FOR UPDATE`, claim races and the savepoint paths | §4.6 | M |
| 15 | Upsert preferences atomically (catch `IntegrityError` or use `INSERT … ON DUPLICATE KEY`) | `upsert_preferences` | XS |
| 16 | Bring `trip_templates`, `ExpenseShare` and calendar tables under `AuditMixin` or document why not | models | S |
| 17 | Replace the leading-wildcard `ILIKE` with a prefix index or full-text search before templates grow | `template_service` | S |
| 18 | Make the minimal-transactions settle-up optional or label the current one "simplified" in the UI | `simplify_debts` | S |
| 19 | Remove comprehensions from PR0/PR5-era code to match the stated rule | `events_service.py`, `expense_service.py` | S |
| 20 | Unify the `ChangeSetApplierFactory.create` unknown-entity error into an `AppError` | `change_set_appliers.py` | XS |

---

## Appendix A: interview talking points

**"Walk me through the architecture of the AI features."**
Every AI feature returns a list of typed ops, never writes. A background task (Cloud Tasks → internal OIDC route → `TaskRunner`) produces the ops; a validator layer treats the model as untrusted; a snapshot records what each op was based on; the user reviews; `accept` claims the task with a conditional UPDATE and applies all ops in one transaction using the accepting user's current role.

**"How do you stop two workers running the same task?"**
`UPDATE ai_tasks SET status='running' … WHERE id=? AND status='queued'`; only one gets rowcount 1. A 5-minute lease with heartbeat covers crashes. Cloud Tasks is at-least-once, so this is required, not optional.

**"What happens if a user edits an event while an AI proposal about it is open?"**
`find_stale` compares the op's `base.updated_at` to the row: CHANGED still applies but is flagged, DELETED is skipped. It is coarse (we know *that*, not *what*).

**"Why not CRDTs or diffs for co-editing?"**
Scope: it is a trip planner, edits are low-frequency and form-based. Events carry entity names only and the client refetches via RTK Query tags. Last-write-wins is a stated limitation; the remote-change warning mitigates open forms.

**"How do you handle money?"**
Decimal, ROUND_HALF_UP, whole-pence shares with the remainder to the payer, balances computed on read, FX rate stored at the spend date, 503 instead of guessing a rate. Weakness: user deletion cascades to expenses; settle-up is greedy.

**"How do you handle timezones?"**
UTC in the database; the AI works in trip-local wall-clock and code converts; templates store offsets + local time; flights carry buffers. Edge not tested: DST gaps.

**"What would you do differently?"**
Land the background-task platform before the features that depend on it; cut each PR from `main`; run frontend tests and ruff in CI.

**"What is not finished?"**
Cost estimates (closed, stale), Google Calendar sync (#41 open and large, unmerged), and the items in §6.

## Appendix B: what I did not verify
- I did not run any test suite, migration, external API, or the app in a browser while writing this. Test counts are `grep` counts of test functions.
- Items tagged **[Inference]** are my reading of the code, not recorded decisions.
- The calendar sync section reflects the worktree at `../event-planner-app-gcal` (PR #41's branch) and may differ from PR #41's current head. The 9 Nov–12 Nov dates, PR numbers, states and hashes in this document were checked against `gh pr list` and `git log`; identifier names were checked with `grep`.
- The PR guide (`_plans/COMPETITIVE_FEATURES_PR_GUIDE.md`) is stale in places (manual-entry flights, `home_currency`, the bounded worker pool) and should not be used as a source of truth.
