# Event Planner App Audit — Findings (2026-10-22)

This audit covers the Flask backend (`event-planner-app-backend`) and the React/TS frontend
(`event-planner-app-frontend`) for bugs, performance, security, reliability, and
maintainability issues. It is a static, read-only code review (no dynamic/penetration
testing). Companion implementation specs for the actionable items live in
[_specs/audit_fixes_spec.md](../_specs/audit_fixes_spec.md).

## Executive Summary

The app is generally well-built: auth middleware correctly derives identity from the server
session (no confused-deputy pattern found anywhere), passwords are hashed with bcrypt, there
is no SQL injection anywhere in the codebase, CORS is scoped to a specific origin with
credentials (not a wildcard), and RTK Query / yup / StateGate conventions are followed in the
large majority of the code. No secrets have ever been committed to git history.

The audit found one high-severity backend access-control bug (mass-assignment on itinerary
update), a cluster of high-severity reliability/operational gaps (no timeout on external
AI/Maps calls, zero CI pipeline), and a long tail of medium/low findings — mostly convention
violations, missing test coverage, and small performance/maintainability cleanups.

## Checks not performed
- Live `npm audit` / `pip-audit` dependency CVE scan (needs network access/approval to run).
- Dynamic/runtime verification (timezone-naive-vs-aware DB comparison behavior, migration
  backfill behavior against a populated table, how/whether `run_reminders.py` is actually
  scheduled outside this repo).
- Whether the (now-accepted-as-fine) hardcoded Google Maps key has referrer restrictions set
  in the Google Cloud Console.
- Production environment variable values (only local `.env` existence/gitignore status was
  checked, not its contents).
- Penetration testing of a running instance.

## Reviewed — not issues (confirmed by the team)

- **`App.tsx:141,149,157`** — `/`, `/addtrip`, `/trips/:tripId` pass `isAuth={true}` to
  `RequireAuth` instead of the real `isAuth` state. **By design**: the app intentionally
  allows anonymous users to create and view trips, so these routes aren't meant to redirect
  logged-out visitors the way `/invites`/`/settings` do. No fix needed.
- **`main.tsx:36`** — Google Maps API key is hardcoded in source rather than read from
  `import.meta.env.VITE_GOOGLE_MAPS_API_KEY`. Confirmed acceptable as-is. No fix needed.

## High severity

### H1. Mass-assignment on itinerary update exposes join-code secrets and `is_anonymous`
- Category: Security (access control)
- Evidence: `event-planner-app-backend/src/services/itineraries_service.py:229-245`,
  `src/schemas/itinerary_schema.py:11-51`, `src/routes/itinerary_routes.py:122-126`
  ```python
  # itineraries_service.py — update_itinerary()
  for k, v in data.items():
      if hasattr(itinerary, k):
          setattr(itinerary, k, v)
  ```
  `ItinerarySchema` never declares `viewer_code`, `editor_code`, `admin_code`, `is_anonymous`,
  or `updated_at` as `dump_only`, so Marshmallow's `SQLAlchemyAutoSchema` auto-generates them
  as full load+dump fields. The route loads with `schema.load(request.json, partial=True)`
  and this setter applies every key with no allow-list.
- Problem: these join-code fields are security-relevant — `invite_service.join_itinerary`
  grants a role to anyone who presents the matching code. `update_event`
  (`events_service.py:70-82`) and `update_accommodation` (`accommodation_service.py:108-120`)
  both use an explicit allow-list for exactly this reason; `update_itinerary` is the one
  outlier that doesn't.
- Impact: any trip ADMIN can `PATCH` the itinerary with
  `{"adminCode": "...", "editorCode": "...", "viewerCode": "...", "isAnonymous": true}` and
  silently rewrite the trip's access-control secrets or flip anonymous sharing on.
- Effort: **Small**

### H2. No timeout on AI (Gemini) or Google Maps calls inside request handlers
- Category: Reliability / Performance
- Evidence: `src/services/ai_services.py:72-77` (Gemini call, no timeout; the Groq fallback at
  line 107 does set `timeout=10.0`), `src/utils/location_utils.py:12`
  (`googlemaps.Client(key=...)` with no timeout kwarg), called directly from
  `src/routes/ai_routes.py:26-28,51-58,90-91`.
- Problem: the gunicorn deployment runs only 2 workers × 4 threads (8 total request slots). A
  slow/hanging third-party call occupies one of those 8 slots indefinitely.
- Impact: a flaky/slow Gemini or Maps API response degrades into a partial outage of the
  entire app, not just the AI feature.
- Effort: **Medium**

### H4. No CI pipeline exists at all
- Category: Maintainability / Reliability
- Evidence: `.github/workflows/` exists but is empty (confirmed via `find` and
  `git ls-files .github/`).
- Problem: no automated test run, lint check, or build verification gates any change. All
  existing test suites (backend pytest, frontend Playwright) only run if someone remembers to
  run them locally.
- Impact: regressions can land and ship undetected.
- Effort: **Medium**

## Medium severity

- **M1** — AI endpoints (`ai_routes.py:40-44,82`) accept `pace`/`companions`/`transport`/
  `interests` via `request.json.get(...)` with no schema, no length caps, no allow-listed
  values, before interpolating them into the LLM prompt (`ai_services.py:168-237`).
  Prompt-injection surface + unbounded token-cost risk.
- **M2** — Several routes read `request.json.get(...)` directly: `wishlist_routes.py:67, 121,
  268-269, 305`. If the request body isn't valid JSON, `request.json` is `None` and
  `.get(...)` raises an unhandled `AttributeError` (not caught by any registered error
  handler, bypasses the `api_response` envelope).
- **M3** — Raw exception text leaked to the client: `timezone_service.py:53-58`
  (`f"Failed to determine timezone: {str(e)}"` propagated verbatim via the global
  `ValidationError` handler).
- **M4** — No idempotency guard on the reminder job: `notification_service.py:182-216`
  (`check_upcoming_event_reminders`) sends a push to every member on every invocation with no
  "already notified" flag and no lock against overlapping runs. No scheduler config was found
  in this repo, so real-world invocation frequency is unverified.
- **M5** — Missing `rollback()` on commit failure: `accommodation_service.py` (3 commits, 0
  rollbacks), `auth_service.py` (`register_user:38`), `notification_service.py` (6 commits, 0
  rollbacks) — contrast with `events_service.py`/`invite_service.py`/`itineraries_service.py`/
  `packing_item_service.py`/`wishlist_service.py`, which consistently wrap commits in
  try/except/rollback.
- **M6** — N+1 patterns: reminder fan-out is O(events × members) with a separate query +
  commit per member (`notification_service.py:192-214`); AI geocoding calls Google Maps twice
  per suggested venue in a loop, creating a new client each call (`ai_services.py:258-281`,
  `location_utils.py:12`).
- **M7** — Missing indexes: `invite_model.py:23-25` (`itinerary_id`, unlike sibling models),
  `packing_item_model.py:32-37` (`checked_by_id`, unlike `owner_id`/`itinerary_id` in the same
  model).
- **M8** — Frontend: missing success toast on ~8 mutation flows (event creation, invite
  creation, adding a packing item, event edit/delete, remove-user/role-update, AI event
  optimisation, packing-item checkbox toggle, wishlist voting), plus one fully silent failure
  with no toast at all (`NotificationBell.tsx:42-49`, mark-as-read).
- **M9** — Frontend unit tests are scaffolded but empty (`src/utils/__tests__/`,
  `src/features/api/__tests__/` have zero files; no `test` script, no `vitest.config.*`).
  Backend has zero tests for `ai_services.py` and `notification_service.py` (the most complex,
  highest-risk code) and no route tests for `accommodation_routes.py`, `ai_routes.py`,
  `notification_routes.py`, `packing_item_routes.py`.
- **M10** — Frontend bundle: `docx`/`ics` statically imported into the `TripPage` chunk
  (`trips/utils.ts:17-18`, used only on a button click); `@vis.gl/react-google-maps`'s
  `APIProvider` wraps the entire app at the root (`main.tsx:8,47`), forcing the maps library
  into every route's initial load including `/login` and `/about`.
- **M11** — `AddOrUpdateUserRoleSchema` (`user_schema.py:99-116`) is dead code: it requires an
  `email` field, but the only role-update route (`user_routes.py:34-44`) takes the target user
  from the URL path and only needs `role` — the schema's shape doesn't actually match this
  endpoint, which is presumably why it was never wired up. The route's existing manual check
  (`if not new_role or not UserRole.has_value(new_role)`) is already correct and sufficient.

## Low severity (cleanup sweep)

- Doubled rate-limit decorators with the same value: `itinerary_routes.py:81-82`,
  `packing_item_routes.py:65-66`, `ai_routes.py:24-25,35-36,79-80`.
- CORS default origin fallback missing scheme (`"localhost:5173"` instead of
  `"http://localhost:5173"`) in `src/__init__.py`'s `configure_app`.
- SPA 404 fallback returns a raw dict instead of `api_response(...)` (`src/__init__.py`,
  `register_frontend`).
- Duplicated exception-handling boilerplate unique to `wishlist_routes.py` (every handler
  re-wraps what the global `AppError` handler already does).
- Debug `print()`/`console.log` left in: `notification_service.py:146,188,189,201`,
  `invite_service.py:103-104`, `apiSlice.ts:10` (logs the backend URL on every app load).
- Dead/duplicate code: `openai==0.27.10` unused dependency; duplicate `ApiError`/`APIError`
  interfaces in `utils.ts:21-23,36-38` (some components cast to the looser `APIError` instead
  of using the existing `isApiError` guard, e.g. `AddWishlistForm.tsx:39`); `@date-fns/tz`
  declared in `package.json` but never imported, alongside the actually-used `date-fns-tz`.
- Model type-hint/nullable mismatches (`Mapped[str]` on columns that are `nullable=True`) in
  `accommodation_model.py:28`, `wishlist_model.py:57-61`; stale "TODO: add creator/last_editor"
  comments where those relationships already exist (`packing_item_model.py:10-11`,
  `wishlist_model.py:15`).
- `: any`/`as any` concentrated almost entirely in `TripCalendar.tsx` (11 occurrences) — rest
  of the frontend is clean.
- Hardcoded Tailwind colors instead of semantic theme classes: `UserCoords.tsx:53,55`,
  `TripCalendar.tsx:119`.
- `StateGate` not used for loading/error states in `RequireAuth.tsx:16`, `RequireGuest.tsx:16`,
  `JoinTrip.tsx:51-56`, `NotificationBell.tsx:105-113`.

## Needs verification (flagged, not confirmed)

- Timezone-naive-vs-aware comparison in `check_upcoming_event_reminders`
  (`notification_service.py:183`) — needs a live DB check against actual MySQL behavior.
- Migration `8184c4bd2559` adds `NOT NULL` audit columns with no backfill step — risk only if
  ever replayed against a populated table.
- Flask-Limiter's Redis-backed storage (`STORAGE_URI`) is correctly configured in local `.env`
  but not verified in the actual deployed environment.
- Exact scheduling mechanism for `run_reminders.py` — not present anywhere in this repo.
