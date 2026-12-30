# Engineering Specification: Audit Fix-Up Sweep

This specification translates [_plans/audit_findings_2026-10.md](../_plans/audit_findings_2026-10.md)
into implementation-ready fixes. Every fix below is the **simplest change that upholds the
pattern already established elsewhere in the same file/module** — no new abstractions, no new
dependencies, no schema/validation heavier than what surrounding code already does.

Excluded by product decision (see findings doc "Reviewed — not issues"): the `isAuth={true}`
routes in `App.tsx` (by design — anonymous trip access) and the hardcoded Google Maps key in
`main.tsx` (accepted as-is).

---

## 1. Fix immediately

### 1.1 H1 — Allow-list `update_itinerary` fields

**File**: `event-planner-app-backend/src/services/itineraries_service.py`

Mirror the exact allow-list pattern already used in `events_service.update_event` and
`accommodation_service.update_accommodation`.

Before (lines 229-245):
```python
def update_itinerary(itinerary_id: int, data: dict):
    try:
        stmt = select(Itinerary).where(Itinerary.id == itinerary_id)
        itinerary = db.session.execute(stmt).scalar_one_or_none()

        if not itinerary:
            raise ItineraryDoesNotExistError()

        for k, v in data.items():
            if hasattr(itinerary, k):
                setattr(itinerary, k, v)

        db.session.commit()
        return itinerary
    except Exception:
        db.session.rollback()
        raise
```

After:
```python
def update_itinerary(itinerary_id: int, data: dict):
    try:
        stmt = select(Itinerary).where(Itinerary.id == itinerary_id)
        itinerary = db.session.execute(stmt).scalar_one_or_none()

        if not itinerary:
            raise ItineraryDoesNotExistError()

        for k, v in data.items():
            if k in [
                "name",
                "destination",
                "latitude",
                "longitude",
                "description",
                "start_date",
                "end_date",
                "updated_by_id",
            ]:
                setattr(itinerary, k, v)

        db.session.commit()
        return itinerary
    except Exception:
        db.session.rollback()
        raise
```

**Verification**: `PATCH /api/itineraries/<id>` with `{"adminCode": "x"}` must leave
`admin_code` unchanged; existing itinerary-update tests/route tests must still pass.

---

## 2. Fix next

### 2.1 H2 — Add timeouts to Gemini and Google Maps clients

**File**: `event-planner-app-backend/src/services/ai_services.py` (Gemini client construction,
~line 72) and `event-planner-app-backend/src/utils/location_utils.py:12`.

For `location_utils.py`, add an explicit timeout to the client constructor:
```python
# Before
gmaps = googlemaps.Client(key=api_key)

# After
gmaps = googlemaps.Client(key=api_key, timeout=10)
```

For `ai_services.py`, add a `timeout` to the Gemini `generate_content` call, matching the
pattern already used for the Groq fallback (`timeout=10.0` at line 107):
```python
# Gemini call — add a request_options/timeout kwarg consistent with the google-genai SDK's
# supported timeout parameter, mirroring the Groq client's existing timeout=10.0 convention.
```
(Exact kwarg name depends on the installed `google-genai` SDK version — confirm the supported
timeout parameter name against the installed `google.genai` client docs before editing, since
this is the one case in this sweep where the call signature needs a quick doc check rather
than being a pure mechanical change.)

**Verification**: manually simulate a slow response (e.g. temporarily point at an unreachable
host) and confirm the request fails fast instead of hanging.

### 2.2 H4 — Minimal CI workflow

**File (new)**: `.github/workflows/ci.yml`
```yaml
name: CI
on:
  pull_request:
    branches: [main]
jobs:
  backend:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: event-planner-app-backend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -r requirements.txt -r requirements-dev.txt
      - run: pytest
  frontend:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: event-planner-app-frontend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
      - run: npm ci
      - run: npm run lint
      - run: npm run build
```

**Verification**: open a throwaway PR and confirm both jobs run and pass.

### 2.3 M5 — Add rollback to commits missing it

**Files**: `event-planner-app-backend/src/services/accommodation_service.py`,
`auth_service.py`, `notification_service.py`.

Wrap each bare `db.session.add(...); db.session.commit()` (or standalone `db.session.commit()`)
call site in the same try/except/rollback shape already used in `events_service.py`:
```python
try:
    ...
    db.session.commit()
except Exception:
    db.session.rollback()
    raise
```
Apply this to: `accommodation_service.create_accommodation` (~line 62),
`update_accommodation` (~line 124), `delete_accommodation` (~line 142);
`auth_service.register_user` (~line 38); `notification_service.subscribe_user` (~line 51),
`unsubscribe_user` (~line 66), `mark_notification_read` (~line 102),
`mark_all_notifications_read` (~line 117), `send_push_notification` (~line 135, plus the
per-subscription delete/commit at ~line 174-175).

**Verification**: existing service unit tests must still pass; no behavior change on the
happy path, only on an exception path.

### 2.4 M3 — Stop leaking raw exception text

**File**: `event-planner-app-backend/src/services/timezone_service.py:53-58`

Before:
```python
except googlemaps.exceptions.ApiError as e:
    raise ValidationError({"timezone": [f"Google Maps API error: {str(e)}"]})
except Exception as e:
    raise ValidationError({"timezone": [f"Failed to determine timezone: {str(e)}"]})
```

After:
```python
except googlemaps.exceptions.ApiError as e:
    logger.exception("Google Maps API error while resolving timezone")
    raise ValidationError({"timezone": ["Unable to determine timezone for this location."]})
except Exception as e:
    logger.exception("Failed to determine timezone")
    raise ValidationError({"timezone": ["Unable to determine timezone for this location."]})
```
(Add `logger = logging.getLogger(__name__)` at module level if not already present — check
other service files for the existing logger-setup convention and match it.)

**Verification**: trigger a Maps API error (e.g. invalid coordinates) and confirm the client
receives a generic message while the real error appears in server logs.

### 2.5 M2 — Guard against a `None` JSON body

**File**: `event-planner-app-backend/src/routes/wishlist_routes.py` (lines 67, 121, 268-269, 305)

Simplest fix: replace each `request.json.get(...)` with a `request.get_json(silent=True) or
{}` lookup so a malformed/missing body returns a clean 400 through existing checks instead of
raising an unhandled `AttributeError`. Example (line 67, `create_wishlist_route`):
```python
# Before
name = request.json.get("name")

# After
body = request.get_json(silent=True) or {}
name = body.get("name")
```
Apply the same `body = request.get_json(silent=True) or {}` substitution at line 121
(`update_wishlist_route`), lines 268-269 (`promote_item_route`), and line 305
(`vote_for_wishlist_item_route`) — each already has an existing `if not X: return
api_response(..., status_code=400)` check right after, so this purely fixes the crash case
without changing any validation logic.

**Verification**: `POST` to each affected route with no body / `Content-Type: text/plain`
and confirm a 400 `api_response` instead of a 500.

### 2.6 M1 — Validate AI route payloads

**File (new)**: add to `event-planner-app-backend/src/schemas/event_schema.py` (or a new
`ai_schema.py` if the team prefers keeping AI-specific schemas separate — follow whichever
existing file naming convention the team already uses for schema grouping).
```python
class EventSuggestionRequestSchema(Schema):
    date = fields.String(required=True, error_messages={"required": "Date is required."})
    pace = fields.String(
        load_default="balanced",
        validate=validate.OneOf(["relaxed", "balanced", "packed"]),
    )
    companions = fields.String(
        load_default="couple",
        validate=validate.OneOf(["solo", "couple", "family", "friends"]),
    )
    transport = fields.String(
        load_default="public_transport",
        validate=validate.OneOf(["walking", "public_transport", "car", "rideshare"]),
    )
    interests = fields.List(fields.String(validate=validate.Length(max=50)), load_default=None)
```
(Confirm the actual intended enum values for `companions`/`transport` with the team/product —
the options above are inferred from the prompt text in `ai_services.py:189-200`; adjust to
match whatever values the frontend actually sends.)

**File**: `event-planner-app-backend/src/routes/ai_routes.py:37-44`
```python
# Before
date = request.json.get("date")
pace = request.json.get("pace", "balanced")
companions = request.json.get("companions", "couple")
transport = request.json.get("transport", "public_transport")
interests = request.json.get("interests")

if not date:
    return api_response(success=False, error="Date is required.", status_code=400)

# After
try:
    validated = EventSuggestionRequestSchema().load(request.get_json(silent=True) or {})
except ValidationError as err:
    return api_response(success=False, error=err.messages, status_code=400)

date = validated["date"]
pace = validated["pace"]
companions = validated["companions"]
transport = validated["transport"]
interests = validated["interests"]
```

**Verification**: submit an out-of-range `pace`/`companions`/`transport` value and confirm a
400 with a clear validation message instead of it reaching the LLM prompt unchecked.

### 2.7 M4 — Idempotency guard on the reminder job

**File**: `event-planner-app-backend/src/models/event_model.py`

Add one nullable column (simplest possible state, no new table):
```python
reminder_sent_at: Mapped[Optional[datetime]] = mapped_column(
    DateTime(timezone=True), nullable=True
)
```
Generate the Alembic migration: `flask db migrate -m "add reminder_sent_at to events"` then
`flask db upgrade`.

**File**: `event-planner-app-backend/src/services/notification_service.py:182-216`
```python
# Before
stmt = select(Event).where(Event.start_at >= now, Event.start_at <= future_window)
upcoming_events = db.session.execute(stmt).scalars().all()
...
for event in upcoming_events:
    ...
    for member in memberships:
        send_push_notification(...)
        total_sent += 1

# After
stmt = select(Event).where(
    Event.start_at >= now,
    Event.start_at <= future_window,
    Event.reminder_sent_at.is_(None),
)
upcoming_events = db.session.execute(stmt).scalars().all()
...
for event in upcoming_events:
    ...
    for member in memberships:
        send_push_notification(...)
        total_sent += 1
    event.reminder_sent_at = datetime.now(timezone.utc)
    db.session.commit()
```

**Verification**: call `check_upcoming_event_reminders()` twice in a row in a test and confirm
the second call sends zero notifications for events already marked.

---

## 3. Improvements to schedule

### 3.1 M8 — Add missing toasts

**Files**: `AddEventForm.tsx`, `InviteUserForm.tsx`, `PackingItems.tsx`,
`useUpdateEvent.ts:26-56`, `UserRow.tsx:38-69`, `DayCard.tsx:82-96`, `PackingItem.tsx:30-47`,
`WishlistItemCard.tsx:232-256`, `NotificationBell.tsx:42-49`.

Pattern to apply everywhere (match the existing `toast.success`/`toast.error` usage already
present elsewhere in each of these same files, e.g. the error branch that already exists):
```tsx
try {
  await mutationTrigger(args).unwrap();
  toast.success("Done."); // use a message consistent with the action, matching sibling
                           // components' phrasing (e.g. AddAccommodationForm.tsx)
} catch (err) {
  toast.error(isApiError(err) ? err.data.message : "Something went wrong. Please try again.");
}
```
For `NotificationBell.tsx:42-49`, replace the bare `console.error` with `toast.error(...)`
using the same guard.

**Verification**: trigger each mutation in the running app and confirm both a success and an
error toast appear as expected.

### 3.2 M9 — Stand up minimal test scaffolding

**Frontend**: add `"test": "vitest run"` to `package.json` scripts, add a minimal
`vitest.config.ts` (reuse the existing `vite.config.ts` plugins/resolve config), and add a
first test file for `src/features/api/utils.ts`'s `isApiError`/`isValidationError` guards
(pure functions, no mocking needed — the simplest possible starting point).

**Backend**: add `tests/unit/services/test_ai_services.py` and
`tests/unit/services/test_notification_service.py`, following the existing structure/fixtures
already used in `tests/unit/services/test_events_service.py` (mock the Gemini/Maps/webpush
clients rather than calling real external services).

**Verification**: `npm run test` and `pytest` both pass locally and (once 2.2 lands) in CI.

### 3.3 M6 + M7 — N+1 fixes and missing indexes

**File**: `event-planner-app-backend/src/models/invite_model.py:23-25`
```python
# Before
itinerary_id: Mapped[int] = mapped_column(ForeignKey("itineraries.id", ondelete="CASCADE"))

# After
itinerary_id: Mapped[int] = mapped_column(
    ForeignKey("itineraries.id", ondelete="CASCADE"), index=True
)
```

**File**: `event-planner-app-backend/src/models/packing_item_model.py:32-37` — add
`index=True` to the `checked_by_id` column the same way.

Generate one migration for both: `flask db migrate -m "add missing indexes on invite and
packing_item FKs"` then `flask db upgrade`.

For the N+1 fan-out in `notification_service.check_upcoming_event_reminders`, batch the
per-member work: load all `ItineraryUser` + `NotificationSubscription` rows for the event's
itinerary in one query each (reusing the `selectinload` pattern already used in
`itineraries_service.py`) instead of one query per event/member, and move the per-member
`db.session.commit()` in `send_push_notification` to a single commit after the loop in the
caller.

**Verification**: existing reminder/notification tests pass; confirm via query count
(e.g. SQLAlchemy's `Engine` echo or a query-counting test fixture) that the number of SELECTs
no longer scales linearly with member count.

### 3.4 M10 — Defer heavy bundles

**File**: `event-planner-app-frontend/src/features/trips/components/TripSummary.tsx:21`
```tsx
// Before
import { exportToCalendar, exportToDoc } from "../utils";

// After — call these dynamically inside the click handlers instead of importing at module scope
const handleExportDoc = async () => {
  const { exportToDoc } = await import("../utils");
  exportToDoc(/* ...args */);
};
```
(Keep any pure, non-`docx`/`ics`-dependent helpers in `trips/utils.ts` as a regular import if
splitting the file is simpler than converting every call site — whichever is the smaller diff.)

**File**: `event-planner-app-frontend/src/main.tsx:8,47` — move the `<APIProvider>` wrapper
from the app root down into the route tree that actually renders map UI (trip-detail routes),
rather than wrapping the whole `<App/>`.

**Verification**: `npm run build` and compare the `TripPage` chunk size before/after in the
Vite build output; confirm `/login` no longer pulls in `@vis.gl/react-google-maps`.

### 3.5 M11 — Remove the dead schema

**File**: `event-planner-app-backend/src/schemas/user_schema.py:99-116`

Delete `AddOrUpdateUserRoleSchema` entirely — it requires an `email` field that doesn't match
the only role-update route's actual shape (`user_id` from the URL path), so wiring it in would
be a worse fit than the route's existing manual `UserRole.has_value(new_role)` check, which
already does the job correctly.

**Verification**: `grep -rn AddOrUpdateUserRoleSchema src/` returns no results after removal;
existing user-role tests still pass.

---

## 4. Optional cleanups

Batch into one or two chore PRs — each is a mechanical, independent, single-file change:

- **Doubled rate limiters**: delete the second `@limiter.limit(...)` decorator (the one
  without `key_func=get_user_or_ip`) at `itinerary_routes.py:81-82`,
  `packing_item_routes.py:65-66`, `ai_routes.py:24-25,35-36,79-80`.
- **CORS default scheme**: `src/__init__.py`, change
  `os.getenv("FRONTEND_URL", "localhost:5173")` to
  `os.getenv("FRONTEND_URL", "http://localhost:5173")`.
- **SPA 404 response shape**: `src/__init__.py`'s `register_frontend`, change
  `return {"error": "Not found"}, 404` to
  `return api_response(success=False, error="Not found", status_code=404)`.
- **`wishlist_routes.py` duplication**: remove the per-handler
  `except (UserNotAuthorisedError, ItineraryDoesNotExistError, BadRequestError)` blocks and let
  these propagate to the global `AppError` handler, matching every other route file.
- **Debug output**: delete the `print(...)` calls in `notification_service.py:146,188,189,201`
  and `invite_service.py:103-104` (replace with `logger.debug(...)` only if that information is
  genuinely still needed); delete the `console.log(import.meta.env.VITE_API_URL)` at
  `apiSlice.ts:10`.
- **Dead dependencies**: remove `openai` from `requirements.txt` (confirmed unused via
  `import openai` grep); remove `@date-fns/tz` from `package.json` (confirmed unused, the
  codebase uses `date-fns-tz`).
- **Duplicate error types**: in `src/features/api/utils.ts`, delete one of `ApiError`/
  `APIError` and update the handful of components casting to the removed name (`AddWishlistForm.tsx:39`,
  `WishlistCard.tsx:65,80`) to use the surviving `isApiError` guard instead of a raw cast.
- **Model type-hint mismatches**: change `accommodation_model.py:28` and
  `wishlist_model.py:57-61` field types to `Mapped[Optional[str]]`/`Mapped[Optional[float]]` to
  match their actual `nullable=True` columns (no migration needed — type hints only).
- **Stale TODOs**: delete the "TODO: add creator and last editor relationships" comments in
  `packing_item_model.py:10-11` and `wishlist_model.py:15` (the relationships already exist
  further down in the same files).
- **`TripCalendar.tsx` typing**: replace the 11 `: any`/`as any` occurrences with the actual
  types from `react-big-calendar`'s exported types (e.g. `CalendarProps`, the library's own
  event type) rather than introducing new local types.
- **Hardcoded colors**: `UserCoords.tsx:53,55` and `TripCalendar.tsx:119` — swap
  `bg-blue-400`/`bg-blue-600`/`bg-blue-200` for the closest existing semantic token (e.g.
  `bg-brand-primary`), checking `index.css` for the right one.
- **`StateGate` adoption**: replace the manual loading/error markup in `RequireAuth.tsx:16`,
  `RequireGuest.tsx:16`, `JoinTrip.tsx:51-56`, and `NotificationBell.tsx:105-113` with
  `StateGate`, following the pattern already used on other pages.
