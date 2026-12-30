# Competitive features: PR guide

This guide covers the PRs that came out of `COMPETITIVE_FEATURE_IDEAS.md`: what each one changes and why, how it is built, what to check, and the order to merge them in.

All facts below come from the PR descriptions and the branches on GitHub. Nothing in these PRs has been run against the hosted database, real Google, or a real AI provider unless it says so.

## 1. Merge order (read this first)

### Already merged into `main`
| PR | What | Notes |
|---|---|---|
| #14 (PR0) | Foundation: single gunicorn worker with threads, Redis in `docker-compose.yml`, services split into flush-only `stage_*` helpers, trip-timezone day fix, viewers blocked from AI writes, `itineraries.budget_amount_gbp` | Migration `c7d8e9f0a1b2` is the current head on `main` |
| #18 (PR1) | AI change-set preview: ops schema, `change_set_service`, preview routes, `ChangePreviewModal` | Fill-in-day and optimise-day no longer write straight away |

### Open PRs, in the order to merge them
Merge one at a time, top to bottom. **Use "Create a merge commit" on every PR. Do not squash and do not rebase-and-merge:** each branch contains the earlier branches' commits, and squashing would make later PRs conflict again.

| # | PR | Branch | Needs first | Migration (revision) |
|---|---|---|---|---|
| 1 | **#24** PR1 follow-up (appliers + test setup) and PR2 (trip preferences, stepper, AI trip generation) | `feat/pr1-change-preview` | nothing | `d8e9f0a1b2c3` trip_preferences |
| 2 | **#15** PR8 Flights | `feat/pr8-flights` | nothing | `f1e2d3c4b5a6` |
| 3 | **#16** PR9 Live co-editing | `feat/pr9-realtime` | #24 | none |
| 4 | **#17** PR5 Budget and expenses | `feat/pr5-budget-expenses` | #24, #15, #16 | `d1e2f3a4b5c6`, `a7b8c9d0e1f2` |
| 5 | **#20** PR6 Currency | `feat/pr6-currency` | #17 | `e2f3a4b5c6d7` |
| 6 | **#19** PR4 Natural-language editing | `feat/pr4-nl-editing` | #20 | none |
| 7 | **#21** PR7a Cost estimates (backend) | `feat/pr7a-cost-estimates` | #19 | `04bf52d2d617` |
| 8 | **#26** PR7b Cost estimate UI | `feat/pr7b-cost-ui` | #21 | none |
| 9 | **#23** PR10 Public templates | `feat/pr10-templates` | #26 | `864964945511` |
| 10 | **#28** PR3 Conversational trip builder | `feat/pr3-trip-builder` | #23 | none |
| 11 | **#27** PR11a Google Calendar sync, backend | `feat/pr11-gcal-sync` | #28 | `3b9c1e5a7d20` |
| 12 | **#29** PR11b Google Calendar sync, UI | `feat/pr11b-gcal-sync-ui` | #27 | none |

How the branches were prepared so that this order works with no manual edits:
- Each branch from #16 onward already contains the branches above it, merged in. Until the earlier PRs land, a PR's "Files changed" tab therefore shows the earlier PRs' changes as well. Once the earlier ones are merged, GitHub shows only that PR's own changes.
- A dry run of the whole sequence from `main` (merging each branch head in this order) gave no conflicts and left one migration head after every step. The final tree is identical to the tip of #29.
- All 12 PRs should target `main`. Check each PR's base before merging it; the stacked PRs (#19, #20, #21, #23, #26, #27, #28, #29) were created against other feature branches and need to be switched to `main`.

## 2. Database migrations (already linear)

The migrations were re-chained on their branches, so you do not need to edit any. The chain, in merge order:

```
c7d8e9f0a1b2  budget_amount_gbp        (main)
 -> d8e9f0a1b2c3  trip_preferences     (#24)
 -> f1e2d3c4b5a6  flights              (#15)
 -> d1e2f3a4b5c6  expenses             (#17)
 -> a7b8c9d0e1f2  flight_price_to_expenses  (#17, moves flights.price_gbp into expenses)
 -> e2f3a4b5c6d7  currency             (#20, still points at d1e2f3a4b5c6 until it is rewritten)
 -> 04bf52d2d617  cost_estimates       (#21, was d8e9f0a1b2c3, which collided with trip_preferences)
 -> 864964945511  trip_templates       (#23, was d1e2f3a4b5c6, which collided with expenses)
 -> 3b9c1e5a7d20  calendar_sync        (#27)
```

- #17's `d1e2f3a4b5c6` was edited in place to add `expenses.flight_id` and unique indexes on the three link columns, so a database that already ran the earlier version must have its expenses tables dropped first. `a7b8c9d0e1f2` creates an expense for every priced flight and then drops `flights.price_gbp`. The rewritten later PRs must use `a7b8c9d0e1f2` as their `down_revision`.
- The merge migration that #26 used to join two heads was deleted, because the chain is now linear.
- After each merge, `flask db heads` should show exactly one head.
- Each migration was checked only by reading the revision graph and rendering SQL offline. None has run against a real database.
- **Do not run migrations against the hosted dev database** (the Aiven MySQL in `.env`). Use a fresh local MySQL, run `flask db upgrade` through the whole chain, then `flask db downgrade` once and upgrade again. Migrations are MySQL-only.
- If you change the merge order, the chain breaks. Tell me and I will re-chain it.

### Problems found and fixed while preparing the order
- `tripSchema.ts` defined `budgetAmountGbp` twice after #17 and #24 combined (TypeScript error). Kept the version that turns an empty string into null.
- PR7a and PR4 both added routes and prompt code in `ai_routes.py`, `ai_services.py` and `change_set_service.py`; both kept.
- PR3 and PR10 each added a way to stage a change set without committing. Kept PR3's `stage_change_set` and pointed the template clone at it.
- The refactored `apply_change_set` rolled back the session on validation errors, which broke a PR7a test. Validation now runs before anything is staged.
- The edit drawer test mounted `TripDetails`, which now subscribes to realtime; the test stubs that hook.
- "Log as expense" pre-fills a GBP amount, so the expense form now defaults that currency to GBP instead of the user's home currency.

## 3. Environment keys

### Backend `.env`
Already used before these PRs: `DATABASE_URL`, `FLASK_SECRET_KEY`, `FLASK_HOST`, `FLASK_PORT`, `ENVIRONMENT`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `GOOGLE_MAPS_API_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`.

| Key | Needed by | Notes |
|---|---|---|
| `STORAGE_URI` | #16 (and rate limits) | Redis URL, for example `redis://localhost:6379`. Used for the rate-limit store, the Socket.IO message queue and live presence. Without it, presence falls back to memory and works on a single instance only. Required in production because it runs several instances. |
| `FRONTEND_URL` | #16 | Allowed origin for Socket.IO CORS. Defaults to `http://localhost:5173`. |
| `GOOGLE_CALENDAR_CLIENT_ID` | #27 | OAuth client of type "Web application", Google Calendar API enabled |
| `GOOGLE_CALENDAR_CLIENT_SECRET` | #27 | |
| `GOOGLE_CALENDAR_REDIRECT_URI` | #27 | `https://<host>/api/calendar/google/callback`; must be registered on the OAuth client |
| `GOOGLE_CALENDAR_WEBHOOK_URL` | #27 | Public HTTPS URL, `https://<host>/api/calendar/google/webhook`. Google cannot call localhost, so use a tunnel in development. |
| `CALENDAR_TOKEN_ENCRYPTION_KEY` | #27 | Fernet key: `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |

#27 adds `event-planner-app-backend/.env.example` with these, and changes `.gitignore` so that file can be committed.

No key is needed for the Frankfurter exchange-rate API (#20).

### Frontend `.env`
- `VITE_API_URL`: already used. #16 connects Socket.IO to the origin of this URL. Vitest tests that make requests also need it set to an absolute URL, for example `http://localhost:5000/api`. A fresh worktree has no `.env`, which makes those tests fail with "Invalid URL".

### Infrastructure
- **New dependencies:** backend `flask-socketio==5.7.1` and `simple-websocket==1.1.0` (#16); frontend `socket.io-client` (#16). #24 commits the Vitest tooling: `jsdom` and `@testing-library/*`.
- **Reverse proxy** must allow WebSocket upgrades on `/socket.io` (#16).
- **Cron:** schedule `run_calendar_sync.py` daily, like `run_reminders.py` (#27). It renews watch channels expiring within two days and pulls every calendar.

## 4. PR by PR

Format: problem and fix, approach, architecture, data flow, file changes, assumptions, things to verify, tradeoffs. Paths are relative to `event-planner-app-backend/` (BE) or `event-planner-app-frontend/` (FE).

---

### #24 PR1 follow-up and PR2: appliers, test setup, trip preferences

**Problem and fix.**
- `change_set_service.py` held one growing if/elif block per entity type. It is now a `ChangeSetApplier` base class, one subclass per entity, and a factory.
- The Vitest setup that the `ChangePreviewModal` tests need was not committed, so they failed on a clean checkout. It is now in the tree.
- PR2: trips had no structured preferences, creation was a single long form, and nothing could generate a whole trip. This adds saved preferences, a five-step form and an AI "generate trip" preview.

**Approach.**
- Appliers prepare (validate with the entity's existing schema) and apply (call the service's flush-only `stage_*` helper). The caller commits once, so a change set is all or nothing.
- Entity-specific behaviour lives in the subclass. The wishlist applier splits `wishlist_name` out of the op data and creates the parent wishlist when needed.
- Generation reuses the shared change-set ops, so the output opens in the same `ChangePreviewModal`.

**New architecture.**
- `ChangeSetApplier` (abstract: `create`, `update`, `delete`, with `extract_context` and defaults as hooks), `EventChangeSetApplier`, `AccommodationChangeSetApplier`, `PackingItemChangeSetApplier`, `WishlistItemChangeSetApplier`, `ChangeSetApplierFactory.create(entity, itinerary_id, user_id)`. A new entity type is a new class plus one registry entry.
- `trip_preferences` table with one row per trip.
- Frontend `Stepper` component and a step-per-file `TripForm`, with one yup schema per step.

**Data flow (generation).**
```
Create & generate -> POST /api/ai/generate-trip/<id>/preview
  -> generate_trip_plan(itinerary_id): reads saved preferences, calls the AI, validates, returns ops (nothing saved)
  -> ChangePreviewModal (user ticks ops) -> POST /api/itineraries/<id>/changes/apply
  -> factory builds an applier per op -> one transaction -> commit
```

**File structure.**
- BE new: `services/change_set_appliers.py`, `services/trip_generation_service.py`, `services/trip_preferences_service.py`, preference model, schema and routes, migration `d8e9f0a1b2c3`.
- BE changed: `services/change_set_service.py` (now delegates), `routes/ai_routes.py`, `utils/rate_limit.py`.
- FE new: `components/Stepper.tsx`, `features/trips/components/steps/*` (Basics, Who, Vibe, Budget, Transport, Review), `features/trips/hooks/useTripForm.ts`, `schemas/preferencesSchema.ts`, `services/preferencesApiSlice.ts`, `src/test-utils/*`, `vitest.config.ts`.
- FE changed: `TripForm.tsx`, `EditTripModal.tsx` (Preferences section), `AutoFillDayForm.tsx` (pre-fills from preferences), `AddTrip.tsx`.

**Assumptions.** Preferences are one row per trip with a field whitelist. Generation is open to admins and editors. The rate limit depends on whether the caller is logged in.

**Verify.**
- Create a trip through all five steps, with and without "Create & generate with AI", signed in and anonymous.
- Edit preferences in `EditTripModal` and check that "Fill in day" pre-fills from them.
- Apply a generated plan with some ops unticked.
- Run the migration locally, upgrade and downgrade.

**Tradeoffs.** Splitting `TripForm` into many step files makes each file small but spreads the form over a folder. Preferences live in their own table rather than as columns on `itineraries`, which keeps the trip PATCH route from accepting preference fields, at the cost of one extra query.

---

### #15 PR8 Flights

**Problem and fix.** Trips had no way to record flights. Flights are now entered by hand and shown in the activities tab, on day cards, in the calendar and in the calendar export.

**Approach.** A `Flight` model with booking fields, plus nullable `status`, `status_updated_at`, `terminal` and `gate` so a live-status API can be added later without a migration. Times are stored in UTC, with each airport's IANA timezone alongside.

**New architecture.** `flight_model`, `flight_schema` (arrival after departure, IATA codes, valid timezone, travellers must be trip members), `flight_service`, `flight_routes`. Frontend has its own RTK slice with per-trip `Flights` tags.

**Data flow.** Form (yup + react-hook-form) -> `flightApiSlice` mutation -> `/api/itineraries/<id>/flights` -> service -> tag invalidation refetches the list. `exportToCalendar` takes `flights` and writes UTC times.

**File structure.**
- BE new: `models/flight_model.py`, `schemas/flight_schema.py`, `services/flight_service.py`, `routes/flight_routes.py`, migration `f1e2d3c4b5a6`.
- FE new: `features/flights/{components,schemas,types.ts,utils.ts,flightApiSlice.ts}`.
- FE changed: `TripActivities.tsx`, `DayCard.tsx`, `TripCalendar.tsx` (flights are not draggable), `TripSummary.tsx`, `trips/utils.ts`.

**Assumptions.** Admins and editors write, viewers read. Non-members and anonymous requests without a valid access code get 401 from `itinerary_access_required` (existing behaviour), not 403. Flights, events and accommodations each have at most one expense. See #17.

**Verify.** Add a flight with airports in different timezones and check the day card and calendar times. Export the calendar and import it into a calendar app.

**Tradeoffs.** Manual entry only, as decided. The live-status columns sit unused until a provider is chosen.

---

### #16 PR9 Live co-editing

**Problem and fix.** Two people editing the same trip could not see each other's changes until they reloaded. Open trips now refetch when someone else saves, show who is viewing, and warn you if the event you are editing changes.

**Approach.** Presence plus refetch only, as decided. When two people save the same thing, the later save wins.

**New architecture.**
- `socketio` instance in `src/extensions.py`, `async_mode="threading"`, WebSocket-only transport, Redis message queue from `STORAGE_URI`. It is skipped in tests.
- `src/realtime/`: `access.py` (socket auth: session cookie, or `access_code` in the `auth` payload), `rooms.py` (`trip:<id>`), `handlers.py`, `change_tracker.py`, `presence.py`.
- `register_tracked_model` is the extension point for new entities. `entityTags.ts` on the frontend maps entities to cache tags and is the matching extension point.

**Data flow.**
```
any write -> SQLAlchemy after_flush: record (trip, entity) in session.info
          -> after_commit: emit trip:changed {trip_id, entities, by_user_id}  (after_rollback: discard)
client useTripRealtime(tripId): ignores own changes, invalidates the mapped RTK tags -> refetch
presence: heartbeat -> Redis hash per trip with TTL -> presence:update broadcast
```
Wishlist items and votes find their trip through the parent row. `run_reminders.py` needs no change: `create_app()` attaches the queue, so its writes are broadcast too.

**File structure.**
- BE new: `src/realtime/*`. BE changed: `extensions.py`, `__init__.py`, `requirements.txt`, `utils/format_response.py`.
- FE new: `features/realtime/{useTripRealtime,usePresence,useRemoteChangeWarning,socket,realtimeSlice,entityTags}.ts` plus `PresenceAvatars` and `DayViewers` components.
- FE changed: `TripSummary.tsx` (avatars), `DayCard.tsx` (viewing indicator), `EditEventModal.tsx` (toast), `store.ts`.

**Assumptions.** Connections with neither a session nor an access code are refused. Any role, including viewer, may join a trip room. The conflict toast is entity-level, not field-level.

**Verify.**
- Open the same trip in two browsers and check live updates and presence.
- Edit an event in one and change it in the other.
- Test with Redis running and two backend processes.
- Check the proxy allows WebSocket upgrades on `/socket.io`.
- No Playwright spec exists, because it would need two browser contexts and a live backend.

**Tradeoffs.** Refetch is simpler and more robust than shipping diffs, but sends a request per change. One gunicorn worker with 100 threads, instead of gevent, avoids conflicts with the Gemini SDK's gRPC but limits per-process concurrency.

---

### #17 PR5 Budget and expenses

**Problem and fix.** There was no way to track spending or split costs. Adds expenses, a Budget tab, balances and settle-up.

**Approach.** Splitwise-style: split evenly among all members, among chosen members, or just the payer. Shares are computed on the server in whole pence, with any rounding remainder given to the payer. Amounts are `Numeric(12,2)`.

**New architecture.** `Expense` (AuditMixin), `ExpenseShare`, `Settlement` models. Balances are a net per person plus a simplified "who owes whom" list from greedy matching. Frontend has an `expenseApiSlice` with `Expenses` and `Settlements` tags.

**Data flow.** Expense form -> `POST /api/itineraries/<id>/expenses` -> service computes shares -> `GET /balances` recomputes net balances -> panel and "Record settlement" -> `/settlements`.

**File structure.**
- BE new: expense and settlement models, schemas, service, routes, migrations `d1e2f3a4b5c6` and `a7b8c9d0e1f2`. Expenses, shares and settlements are tracked for realtime, and event, accommodation and flight reads load their expense without extra queries.
- FE new: `features/expenses/*` (Budget tab, expense list and form, balances panel), and an expense chip (amount and EDIT, or "Add expense") on event, accommodation and flight cards. The budget itself is edited through the existing trip PATCH (admin only).

**Flights.** A newly saved flight with a price creates its expense in the same transaction (transport, split evenly, paid by the saver). The expense is then the only record of the cost, so `flights.price_gbp` is gone. Deleting a flight keeps its expense unlinked.

**Assumptions.** Admins and editors can create expenses; only the creator or an admin can edit or delete. Anonymous-trip owners have no user ID, so their expense writes return 400 "must be signed in". GBP only until #20.

**Verify.** Test an uneven split (such as £10 among 3) and check that shares sum to the total. Try viewer, non-member and anonymous requests. Record a settlement and check balances return to zero.

**Tradeoffs.** Greedy settle-up is simple and gives few transfers, not always the minimum. Server-side shares keep the arithmetic in one place, but editing an expense recomputes all its shares.

---

### #20 PR6 Currency conversion

**Problem and fix.** Expenses were GBP only. Now an expense can be entered in another currency and each user sees totals in their home currency.

**Approach.** `amount` and `currency` store what was paid. `amount_gbp` and `fx_rate` are fixed at the `spent_on` date's rate and recomputed when amount, currency or date changes. Shares, balances and budget stay in GBP.

**New architecture.** `fx_service` calls Frankfurter (ECB, no key) and caches rates in `exchange_rates (date, base, quote)`. Weekends and holidays use the previous business day, cached under both dates. If the API is down and nothing is cached it raises 503, so a wrong rate is never stored. `User.home_currency` (default GBP), `PATCH /api/users/me`, `homeCurrency` in `/auth/check`, and `GET /api/fx/rates?base=` with a one-day in-memory cache that serves a stale copy during an outage.

**Data flow.** Expense form picks a currency -> backend asks `fx_service` for the rate on `spent_on` -> stores both amounts. The frontend `useMoney()` hook reads `/fx/rates` and formats GBP in the home currency.

**File structure.**
- BE new: `exchange_rate` model, `fx_service`, fx routes, user PATCH route, migration `e2f3a4b5c6d7`.
- FE new: `useMoney()` hook, currency card in `Settings.tsx`, currency select with live "≈ £X" on the expense form.

**Assumptions.** "Any ISO currency" means the 31 currencies Frankfurter publishes; others get a 400.

**Verify.**
- The display format. `useMoney().format` shows `€Y (≈ £X)` when the rate is known and plain `£X` while loading. The plan wrote it the other way round, so decide which you want.
- Change an expense's date and check the rate updates.
- Take the network offline and check the 503 and the stale-rate fallback.

**Tradeoffs.** Fixing the rate on the spend date keeps history stable but means totals do not track today's rates. Rates are cached in process memory, so each backend instance warms its own copy.

---

### #19 PR4 Natural-language trip editing

**Problem and fix.** Changing a trip meant editing item by item. A new "Ask AI to edit" drawer takes a request such as "move the museum to Tuesday", proposes changes, and nothing is saved until the user confirms in the preview.

**Approach.** The model sees the trip's items and ids and returns change-set ops or a clarifying reply. Foreign ids, unknown ops or entities and bad times are dropped. Local times from the model are converted to UTC.

**New architecture.**
- `trip_editing_service.edit_trip_with_ai`; `build_edit_ops` turns the sanitised ops into preview ops.
- `ChangeSetApplier.preview(op)` returns an op's API-shaped data. The default dumps through the entity schema, and the wishlist applier overrides it to add `wishlistName`. `build_edit_ops` has no entity-specific checks.
- A reusable `ChatThread` component, also used by #28.

**Data flow.**
```
drawer message + history -> POST /api/ai/edit-trip/<id>/preview
  -> edit_trip_with_ai -> sanitise ops -> build_edit_ops (applier.preview per op)
  -> reply + ops -> ChangePreviewModal -> apply (same endpoint as the other previews)
```

**File structure.**
- BE new: `services/trip_editing_service.py`. BE changed: `change_set_appliers.py` (`preview`), `change_set_service.py` (`build_edit_ops`), `routes/ai_routes.py`, `schemas/ai_schema.py`.
- FE new: `components/ChatThread.tsx`, `features/ai/components/EditTripDrawer.tsx`. FE changed: `aiApiSlice.ts`, `ai/types.ts`, `TripDetails.tsx`.

**Assumptions.** Admins and editors only; the drawer is hidden for viewers. The route is limited to 10 requests per minute.

**Verify.** Try requests that add, change and delete each entity type, an ambiguous request (expect a clarifying reply), and a request that names an item from another trip. Confirm nothing is written until Apply.

**Tradeoffs.** Dropping invalid ops silently keeps the preview usable but hides what the model tried. Stateless history costs more tokens per turn but needs no server storage.

---

### #21 PR7a AI cost estimates (backend)

**Problem and fix.** Items carried no cost. Adds `estimated_cost_gbp` (per person) and `price_tier` (1 to 4) to events, accommodations and wishlist items, and an AI route to fill in estimates for existing items.

**Approach.** The fill-in-day and generation prompts also return estimates, through one shared prompt-rules constant. Invalid estimates are dropped, not the whole suggestion. `POST /api/ai/estimate-costs/<id>/preview` returns update ops for items with no estimate, using the same preview and apply flow.

**Data flow.** Estimate route -> update ops -> `ChangePreviewModal` (shows a "~£X pp" chip and tier) -> apply.

**File structure.** BE: new columns on three models, schema validation (non-negative, tier 1 to 4), prompt constant, route, migration. FE: types, `previewCostEstimates` mutation, chip on the preview rows.

**Assumptions.** Estimates are per person, in GBP, and only guidance.

**Verify.** Run "Estimate costs" on a trip with a mix of priced and unpriced items.

**Tradeoffs.** Per-person figures are scaled by member count in the UI (#26), so a trip whose member count changes shows different totals.

---

### #26 PR7b Cost estimate UI

**Problem and fix.** Estimates were only visible in the preview. Now they show on event and accommodation cards, and the Budget tab compares Planned (estimated), Actual and Budget.

**Approach.** No backend change. A shared `estimates` module holds the formatters and chip, reused by the preview modal. Planned totals are per-person estimates times member count. "Log as expense" pre-fills the expense form with the planned amount.

**File structure.** FE new: `features/estimates/*` (chip and utils), `expenses/planned.ts`, `PlannedBudgetPanel.tsx`, `PlannedItemRow.tsx`, `ai/components/EstimateCostsButton.tsx`. FE changed: `ExpenseForm.tsx` (prefill), `BudgetPage.tsx`, `EventCard.tsx`, `AccommodationCard.tsx`, `ChangePreviewModal.tsx`.

**Verify.** The planned/actual maths with different member counts, and the "Log as expense" flow. Two `ChangePreviewModal` tests fail in its stacked base (they fail the same way on the base). Most likely cause is a missing `VITE_API_URL`; confirm with it set.

**Tradeoffs.** The panel sums estimates for items that have one and ignores the rest, so incomplete estimates understate the plan.

---

### #23 PR10 Public trip templates

**Problem and fix.** No way to share or reuse a trip. Admins can publish a trip as a template, anyone can browse templates, and logged-in users can clone one onto a start date.

**Approach.** A template stores PR1-format ops with `day_offset` and local time in the trip's timezone. Cloning shifts them to the chosen start date, converts local time to UTC with `trip_local_to_utc`, and creates the trip and its items in one transaction (`apply_change_set(..., commit=False)`). Expenses, members and flights are not included. Public responses expose no emails, user IDs, member lists, access codes or personal packing items.

**Data flow.**
```
publish: POST /api/itineraries/<id>/publish (admin) -> snapshot ops -> TripTemplate (republish updates it)
browse:  GET /api/templates, /api/templates/<slug>   (public, rate limited, search + pagination)
clone:   POST /api/templates/<slug>/clone {startDate} (login) -> new itinerary + shifted ops -> one commit
```

**File structure.**
- BE new: `models/trip_template_model.py`, `schemas/trip_template_schema.py`, `services/template_service.py`, `routes/template_routes.py`, migration. BE changed: `change_set_service.py` (commit flag), `exceptions.py`.
- FE new: `features/templates/*`, `pages/Templates.tsx`, `pages/TemplateDetail.tsx`. FE changed: `App.tsx` (lazy public routes), `TripSummary.tsx` ("Publish as template").

**Assumptions.** Templates are public once published. "Use this template" sends logged-out users to login and back.

**Verify.** Clone across a daylight-saving boundary and check the local times hold. Check a public response for leaked fields. No Playwright spec exists.

**Tradeoffs.** A snapshot goes stale if the source trip changes; the owner has to republish. Storing ops, not rows, means a template can be applied through the existing apply code.

---

### #28 PR3 Conversational trip builder

**Problem and fix.** Creating a trip meant filling in a form. The Add Trip page now opens on a chat that asks what it needs, then shows a draft to create or refine. The multi-step form stays behind "Add manually".

**Approach.** Stateless: the client sends the message history each time. The reply is either `{reply, missing, preferencesSoFar}` or `{reply, draft: {trip, preferences, timezone, ops}}`. Planning reuses the whole-trip generator from #24, and creation reuses the change-set code. Rate limits are per hour and per day, tighter for logged-out users.

**Data flow.**
```
chat -> POST /api/ai/trip-builder/chat -> trip_builder_service (prompt, parse) -> question or draft
draft card -> "Create trip" -> POST /api/itineraries/from-draft
  -> one transaction: itinerary + preferences + apply ops (via stage-only helpers)
  -> anonymous callers get anonymousAccessCode, stored as before
```

**File structure.**
- BE new: `services/trip_builder_service.py`, `services/trip_draft_service.py`, `schemas/trip_draft_schema.py`. BE changed: `ai_services.py` (chat formatting), `itineraries_service.py`, `trip_preferences_service.py`, `utils/rate_limit.py`, `utils/location_utils.py`.
- FE new: `features/tripBuilder/*` (chat, draft preview card, hook, slice). FE changed: `pages/AddTrip.tsx`.

**Assumptions.** Logged-out use is allowed. The draft is not saved until the user confirms.

**Verify.** Run the full chat in a browser with the real AI provider; this has only run under test. Create a trip logged-out and check the access code is stored. Hit the rate limits. Press "Keep refining" and confirm the draft updates.

**Tradeoffs.** Anonymous AI use costs money, so the limits matter. A stateless chat is simple but resends the history every turn.

---

### #27 PR11a Google Calendar two-way sync (backend)

**Problem and fix.** Trips could only be exported once. Events and flights now sync both ways with a per-trip Google calendar.

**Approach.**
- OAuth with the calendar scope only. Refresh tokens are Fernet-encrypted in `calendar_connections`.
- Each user and trip gets a calendar named "TripTrack: <trip>" (`trip_calendars`). `calendar_links` ties events and flights to Google events.
- App to Google: PR9's collector now records entity IDs and deletions and notifies listeners. A bounded worker pool pushes upserts and deletes to every connected member, viewers included.
- Google to app: a webhook triggers an incremental sync using `syncToken`. The later edit wins, comparing Google's `updated` with our `updated_at`. Edits, deletions and new events from Google apply only for admins and editors; viewers are one-way.

**New architecture.** `EntitySyncMapper` with one mapper per entity (event, flight) in a registry; a `CalendarClient` protocol over the Google SDK, so tests use a fake; separate push, pull, watch and webhook modules.

**Data flow.**
```
app edit -> change tracker (#16) -> listener -> worker pool -> mapper.to_google -> Google upsert/delete
Google edit -> webhook (channel token) -> incremental pull (syncToken) -> compare updated vs updated_at
             -> mapper.from_google -> applier for editors/admins
run_calendar_sync.py (daily): renew channels expiring within 2 days, pull every calendar
```
Routes under `/api/calendar/google`: `GET status`, `POST connect`, `GET callback`, `DELETE connection`, `PUT|DELETE trips/<id>`, `POST webhook`.

**File structure.** BE new: `src/calendar_sync/*`, calendar models, `run_calendar_sync.py`, `.env.example`, migration `3b9c1e5a7d20`. BE changed: `realtime/change_tracker.py`, `routes/__init__.py`, `exceptions.py`. Settings are read in `calendar_sync/settings.py`; the OAuth, push, pull, watch and webhook code each have their own module in that folder.

**Assumptions.**
- `calendar_links` links through `trip_calendar_id`, since the user is already on the trip calendar.
- Deleting a trip or removing a member leaves the user's Google calendar in place.
- Flights only take rescheduling from Google; other flight fields stay app-owned.

**Verify.** Everything against real Google, which nobody has done: OAuth, watch channels, webhooks, later-edit-wins, viewer one-way, token renewal. Use a staging Google test account and a public tunnel for the webhook URL. Check the migration chain.

**Tradeoffs.** Pushing from a background worker pool keeps requests fast but can lag or drop work if the process restarts mid-push; the daily sync is the safety net. Sync is last-writer-wins, as decided.

---

### #29 PR11b Google Calendar UI

**Problem and fix.** Users need a way to connect Google and choose which trips sync.

**Approach.** A "Google Calendar" card in Settings starts the consent flow and toasts on return (`?calendar=connected`). A "Sync with Google Calendar" / "Stop syncing" item in the `TripSummary` menu is disabled with a hint until connected, and hidden on anonymous trips. Flight changes from other members now refresh the per-trip `Flights` tag.

**File structure.** FE new: `googleCalendarApiSlice` (one `CalendarSync` tag), Settings card, menu item, helper functions. FE changed: `Settings.tsx`, `TripSummary.tsx`, `realtime/entityTags.ts`.

**Verify.** Connect and disconnect, toggle a trip, and check the toasts and disabled states. Not exercised in a browser. The new helper tests pass; no component or Playwright tests were added.

**Tradeoffs.** Viewers can switch sync on (one-way), which keeps the menu consistent but means they can create Google calendars for trips they cannot edit.

---

## 5. Checks to run after each merge
- Backend: `pytest` from `event-planner-app-backend`. Frontend: `VITE_API_URL=http://localhost:5000/api npx vitest run`, `npx tsc -b`, `npm run lint`, `npm run build`.
- `flask db heads` shows exactly one head. `flask db upgrade` on a fresh local MySQL, then `flask db downgrade` once.
- After #16 and #27, run the backend with Redis and open a trip in two browsers.
- Sign in as admin, editor, viewer, non-member and anonymous-with-code on one trip and try one write per feature.

## 6. Known gaps
- No PR has been exercised in a real browser against real AI, Google or a database.
- Playwright specs are missing for PR9, PR10 and PR11.
- 16 older commits already on `main` carry a co-author trailer. Fixing that means rewriting `main`, which has not been done.
- `apiSlice.ts` contains a stray `console.log(import.meta.env.VITE_API_URL)` that is worth deleting.
