# Engineering Specification: Flight Tracking

Live status for saved flights. A trip's members see delays, gates, terminals, cancellations and diversions on the flight, and are notified when something material changes. This builds on the flight search and saved flights shipped in PR8 (see [_plans/COMPETITIVE_FEATURES_PR_GUIDE.md](../_plans/COMPETITIVE_FEATURES_PR_GUIDE.md), "#15 PR8 Flights") and on the idea "Real-time flight status" in [_plans/COMPETITIVE_FEATURE_IDEAS.md](../_plans/COMPETITIVE_FEATURE_IDEAS.md).

Status: design for approval. Nothing is implemented.

## 1. Intent

A group trip falls apart when one flight moves and nobody notices. Today members must check an airline app, and the marketing copy lists "not live tracking, no delay or gate-change alerts" as a limit of flight search. Members should open the trip, or get a notification, and know what changed.

### Goals

- Show live status on each saved flight: state, estimated times, gate, terminal, baggage carousel, diversion airport.
- Notify every trip member when a material change happens.
- Keep the booked times as the saved record everywhere else (Google Calendar, calendar export, AI day planning).
- Stay within a small, predictable provider call budget.
- Make a later switch from polling to provider push alerts a small change.

### Non-goals

- AI re-planning when a flight is disrupted (separate follow-up).
- Price tracking, aircraft position maps or any live map.
- Per-user notification settings, email notifications.
- Estimated times flowing into Google Calendar, the calendar export or AI buffers.
- Plan gating (Pro or Trip Pass). Decided after the OAG quote.
- The OAG alerts webhook itself. The design leaves a seam for it (section 3.6) but does not build it.
- A second provider (AeroDataBox). The provider interface allows it later.

### Anti-goals

Any of these makes the feature a failure even if it technically works:

- False or repeated alarms. A notification for every gate re-publish, or the same delay announced twice.
- Silently changing a booked time. The saved departure and arrival never move.
- Exhausting the provider quota with a few trips.
- Becoming a safety-critical flight tracker. OAG's terms forbid that use (4.1(b)), and the UI must say status is informational.

### Success

- A delay of 15 minutes or more on a saved flight reaches every trip member as one notification within roughly one poll interval, and the card shows the estimate beside the booked time.
- Polling a flight costs about 32 provider calls over its tracking window.
- Status changes never trigger a Google Calendar push and never change `Flight.updated_at`.

## 2. Resolved Product Decisions

| Question | Decision |
| --- | --- |
| Show or notify | Both. |
| Who is notified | All trip members. Flights belong to the trip, not a traveller (the `Flight` model has no traveller field). Anonymous trips with no members notify no one. |
| Which changes notify | Cancellation, diversion, delay of 15 minutes or more (re-notified only when it moves by another 15 or more, including recovering to under 15), and a gate or terminal change from one value to another. Boarding, in-air, landed, baggage carousel and a gate assigned for the first time show on the card but do not notify. |
| Saved times | Booked `depart_at` and `arrive_at` are untouched. Estimates are stored separately and shown beside them. Google Calendar, export and AI planning keep the booked times. |
| Delivery to the browser | The existing Socket.IO trip room, then a refetch. No SSE. Closed tabs use the existing web push. |
| How updates arrive | Poll OAG now, built so OAG push alerts can call the same update step later. |
| Plan gating | Undecided, deferred until OAG's pricing and free-tier answer. Ship behind an environment switch. |

## 3. Approaches

| Approach | What it is | Trade-off |
| --- | --- | --- |
| A. Poll OAG | A scheduler queues a status check per flight in its tracking window. | Works today on the existing key. Call volume grows with flights, and updates lag by up to a poll interval. |
| B. OAG Flight Info Alerts (push) | We register an alert per saved flight and OAG posts changes to a signed webhook. | Near-real-time and cheap on calls. Paid, needs a quote, adds a webhook and an alert lifecycle. |
| **C. Poll first, built for push (chosen)** | A shared update step does comparing, saving, notifying and the realtime refresh. The poll job calls it now, and a webhook can call it later. | Slightly more structure than A, and it does not wait on pricing. |

Chosen by the product owner on the recommendation of C.

## 4. Backend Specification

### 4.1 Where live status is stored

Live status goes in its own table, **not** as columns on `flights`. Reasons found in the code:

- Calendar sync queues a Google push for any committed change to a tracked entity that has a mapper (`calendar_sync/change_listener.py`), and skips a push only when the link's `synced_updated_at` is at least `Flight.updated_at` (`calendar_sync/push.py`). Columns on `flights` would bump `updated_at` on every poll and push an unchanged event to every member's calendar.
- `AuditMixin` models must populate `created_by_id` and `updated_by_id`. A background job has no user, and writing a user would falsify the audit trail.

This deviates from the PR8 note that nullable `status`, `terminal` and `gate` columns would sit on `flights` for a later API. That note was never implemented (the current model has none of them). The product owner should approve this deviation.

New model `FlightStatus` (table `flight_statuses`, no `AuditMixin`), one row per `Flight`:

| Column | Type | Notes |
| --- | --- | --- |
| `id` | Integer PK | |
| `flight_id` | FK `flights.id`, `ON DELETE CASCADE`, unique | |
| `state` | String(16), non-null | `FlightState` StrEnum: `scheduled`, `out_gate`, `in_air`, `landed`, `in_gate`, `canceled` |
| `provider_updated_at` | DateTime(tz), nullable | The provider's `updatedAt` for the status last applied |
| `checked_at` | DateTime(tz), nullable | Last poll that reached the provider |
| `next_check_at` | DateTime(tz), nullable, indexed | Drives the scheduler. Null means tracking has finished |
| `estimated_depart_at`, `estimated_arrive_at` | DateTime(tz), nullable | |
| `departure_terminal`, `departure_gate`, `arrival_terminal`, `arrival_gate`, `baggage_carousel` | String(16), nullable | |
| `diverted_airport_id` | FK `airports.id`, nullable | Via the existing `get_or_create_airport` |
| `last_notified_delay_minutes` | Integer, non-null, default 0 | Hysteresis for the delay rule |
| `created_at`, `updated_at` | DateTime | |

The row is created by the first poll, not when the flight is saved.

An Alembic migration creates the table. It is MySQL-only. Run `flask db upgrade`, `flask db downgrade` once and `flask db upgrade` again against a **fresh local MySQL**, never the hosted Aiven database in `.env`. `down_revision` is whatever `flask db heads` reports locally.

### 4.2 Provider interface

Add to `services/flight_providers/base.py`, next to `FlightApiProvider` and `FlightNumberProvider`:

```python
@dataclass(frozen=True)
class LegStatus:
    departure_airport: str          # IATA, identifies the leg
    arrival_airport: str
    state: FlightState
    updated_at: datetime
    estimated_depart_at: datetime | None
    estimated_arrive_at: datetime | None
    departure_terminal: str | None
    departure_gate: str | None
    arrival_terminal: str | None
    arrival_gate: str | None
    baggage_carousel: str | None
    diverted_airport: str | None    # IATA

class FlightStatusProvider(ABC):
    name: str
    def is_configured(self) -> bool: ...
    def get_statuses(
        self, airline: str, flight_number: str, departure_date: date
    ) -> list[LegStatus]:
        """Every leg the flight number flies that day. Raises FlightProviderError."""
```

`FlightStatusProviderFactory` (in `factory.py`) lists `[OagFlightStatusProvider]` in try order, as the existing factories do.

`OagFlightStatusProvider` shares its request code with `OagFlightProvider`. Extract the HTTP call currently in `OagFlightProvider._request` into a small shared `OagClient`, and add `Content=Status` to the status request. The existing schedule lookup must not change behaviour.

#### OAG v2 field mapping

Source: the Flight Info v2 reference (`GET /flight-instances?version=v2&Content=Status`), read on 2026-12-23. Status arrives as `statusDetails[]` on each flight instance.

| `LegStatus` | OAG field |
| --- | --- |
| `state` | `statusDetails[].state` (`Scheduled`, `OutGate`, `InAir`, `Landed`, `InGate`, `Canceled`) |
| `updated_at` | `statusDetails[].updatedAt` |
| `estimated_depart_at` | `departure.estimatedTime.outGate` |
| `estimated_arrive_at` | `arrival.estimatedTime.inGate` |
| `departure_terminal`, `arrival_terminal` | `departure.actualTerminal`, `arrival.actualTerminal` |
| `departure_gate`, `arrival_gate` | `departure.gate`, `arrival.gate` |
| `baggage_carousel` | `arrival.baggage` |
| `diverted_airport` | `diversionAirport.iata` |
| leg identity | `departure.airport.iata`, `arrival.airport.iata` (top-level) |

Not confirmed by the documentation and to be settled by the live fixture (section 8, item 1): the exact shape of the `outGate` and `inGate` objects, which entry of `statusDetails[]` is the current one, and the values of `irregularOperationType` and `diversionType`. If `outGate` or `inGate` carry only a clock time, derive the estimate as the booked time plus `outGateVariation` or `inGateVariation` (`d.HH:mm:ss`, per the docs).

A flight number can fly several legs on one date. Match each returned leg to a saved `Flight` by departure and arrival IATA code.

### 4.3 Applying an update

New module `flight_tracking/` (a package alongside `calendar_sync/`, `ai_tasks/`). It holds the update step, the detectors, the scheduler and the job. Nothing in `flight_service.py` changes.

`apply_status(flight: Flight, leg: LegStatus) -> list[FlightChange]`:

1. Load or create the flight's `FlightStatus`.
2. If `leg.updated_at` is not newer than `provider_updated_at`, update `checked_at` and `next_check_at` only, and return no changes.
3. Take a frozen `FlightStatusSnapshot` of the stored values, write the new values, and run every registered detector on `(previous, new, flight)`.
4. Set `last_notified_delay_minutes` when the delay detector fired.
5. Commit the status row. Realtime emit follows from the commit (section 4.5).
6. Notify trip members for any returned changes (section 4.4).

Applying the same update twice produces no second notification, because the stored state has already moved forward.

#### Change detection (open for extension)

Each kind of change is one class implementing `ChangeDetector.detect(previous, new, flight) -> FlightChange | None`, registered in a list, so a new kind is a new class. This follows the `AiTaskHandler` and `EntityValidator` pattern in the project.

| Detector | Fires when |
| --- | --- |
| `CancellationDetector` | State becomes `canceled`. |
| `DiversionDetector` | `diverted_airport` goes from none to set, or changes. |
| `DelayDetector` | The effective delay moves by 15 minutes or more from `last_notified_delay_minutes`. Effective delay is the delay if it is 15 minutes or more, else 0. The delay is measured on departure until the state reaches `out_gate`, and on arrival after that. A delay that recovers below 15 minutes after being notified fires a "back on schedule" change. |
| `GateChangeDetector` | A departure or arrival gate or terminal goes from one non-empty value to a different non-empty value. A first assignment does not fire. |

`FlightChange` is a frozen dataclass: `kind` (StrEnum), `title`, `message`. Several changes from one update are combined into a single notification.

### 4.4 Notification

Reuse `notification_service.send_push_notifications_bulk(user_ids, title, message, link_url)`, which writes the in-app notification and sends web push. Recipients are the `ItineraryUser` rows of the flight's trip, queried as `check_upcoming_event_reminders` does. `link_url` is `/trips/{itinerary_id}`.

Wording uses the project's vocabulary (flight, trip). Times are shown in the airport's local time using the existing timezone helpers.

Failure behaviour: the status commit happens first. If notifying then fails, log it and continue. A missed notification is preferred to losing the new state and notifying again on every retry. Web push is best-effort. The in-app notification row is the record.

### 4.5 Realtime and Google Calendar

- Register `FlightStatus` with `register_tracked_model` under the entity name **`flight_status`**, resolving the trip through `flight.itinerary_id`. The existing after-commit hook emits a trip change to the Socket.IO room, and the frontend refetches the Flights tag (section 5). This must also work from a background job with no request context. Verify it (section 8, item 3).
- No calendar mapper exists for `flight_status`, so `has_mapper("flight_status")` is false and no Google push is queued. `Flight.updated_at` is never touched.

### 4.6 Polling

#### Tracking window and cadence

A flight is tracked from 48 hours before departure until its state is `in_gate` or `canceled`, or until 3 hours after its booked arrival, whichever comes first. The next check is scheduled from the time left to departure. Defaults live in one constants module so they can be tuned:

| When | Interval |
| --- | --- |
| More than 24 h before departure | 12 h |
| 6 to 24 h before | 2 h |
| Less than 6 h before | 20 min |
| After departure (out of gate or in air) | 60 min |

That is about 32 calls per flight (2 + 9 + 18 + 3), or roughly 31 flights per month on OAG's free 1,000 calls.

#### Scheduler and jobs

- `POST /api/internal/flight-tracking/scheduled`, protected by `cloud_tasks_only`, called every 10 minutes by Cloud Scheduler. It selects flights in the tracking window with `next_check_at` due or no status row yet, groups them by `(airline, flight_number, local departure date)`, and queues one `PollFlightStatusJob` per group. One provider call updates every leg of a multi-leg flight number.
- `POST /api/internal/flight-tracking/jobs/poll`, also `cloud_tasks_only`. It runs the job: call the provider, match legs, `apply_status` for each, set `checked_at` and `next_check_at`.
- Provider failure (`FlightProviderError`): log, set `next_check_at` one interval ahead, return success. No retry storm and no notification. An unexpected exception returns non-2xx so Cloud Tasks redelivers, as calendar sync does.
- The local departure date comes from the existing `_local_departure_date` in `flight_service.py`.

#### Job dispatching

Follow the calendar sync pattern: a payload-schema job class, a registry, and inline, local-thread and Cloud Tasks dispatchers chosen by an environment variable (`FLIGHT_JOB_DISPATCHER`). Today `CalendarJob` and its dispatchers are specific to calendar sync. The three dispatcher classes in `calendar_sync/jobs/dispatchers.py` (inline, thread, Cloud Tasks) differ only in the route and the function that runs the job. The spec proposes extracting them into one shared module parameterised by route and runner, as a behaviour-preserving refactor in its own first commit, so flight tracking does not copy them. If the product owner prefers not to touch calendar sync, copy the three classes and accept the duplication. This is the one structural call needing approval (section 9).

### 4.7 Configuration

| Variable | Purpose |
| --- | --- |
| `FLIGHT_TRACKING_ENABLED` | Default off. Gates the scheduled route and the job. It is a kill switch while the OAG terms, quota and plan gating are unresolved. |
| `OAG_API_KEY` | Already used for flight-number lookup. |
| `FLIGHT_JOB_DISPATCHER` | `cloud_tasks`, `thread` or `inline`. |
| `SERVICE_BASE_URL`, `CLOUD_TASKS_SERVICE_ACCOUNT` | Already used by `cloud_tasks_only`. |

A Cloud Scheduler job for the new route is an operations task, documented in a short runbook alongside `_plans/google_calendar_sync_runbook.md`.

### 4.8 API

No new public routes. `FlightSchema` gains a dump-only nested `status` (`FlightStatusSchema`: state, estimated times, terminals, gates, carousel, diverted airport, `checked_at`), null until the first poll. `GET /api/itineraries/<id>/flights` and the single-flight route return it. Access rules are those of the existing flight routes.

## 5. Frontend Specification

- `features/flights/types.ts`: add a `FlightStatus` interface and `status: FlightStatus | null` on the flight type. No `any`.
- `features/realtime/entityTags.ts`: map the `flight_status` entity to the `Flights` cache tag, so a status change refetches flights.
- Saved flight cards (`SavedJourneyCard`, `SavedJourneyDetails`) show a status chip (state, and delay when 15 minutes or more) and the estimated time beside the booked time ("Est. 14:35"). Details show departure and arrival terminal and gate, and the baggage carousel. A diversion shows "Diverted to {airport}". A cancelled flight shows as cancelled.
- Day cards and the calendar entry for a flight show the chip only. The booked time still places the entry.
- Date and time formatting uses `utils/dateFormattors.ts` and date-fns. Colours use semantic theme classes only. If the theme lacks warning and error tokens suitable for a chip, add them to `index.css` rather than hardcoding.
- A short note on the flights panel: "Flight status is provided by OAG and is informational. Check with your airline." This covers OAG's attribution clause (terms clause 7) and the no-safety-use clause. OAG should confirm the wording is enough for an app screen (section 8).
- No new mutation, so no new toast. No new page, so no route or guard change. The existing `FlightsSkeleton` and `StateGate` usage are unchanged.

## 6. Marketing and Copy

After launch, not before: update `marketing/app/features/content/flight-search.ts` and the FAQ, which currently say there is no live tracking or delay alerts. Do this only once tracking is enabled in production.

## 7. Testing

Backend (pytest):

- Each detector, table-driven. Include the delay hysteresis: 20 minutes notifies, 25 does not re-notify, 40 re-notifies, recovery to 10 notifies "back on schedule", and a first gate assignment does not notify.
- `apply_status`: same update applied twice gives one notification; an older `provider_updated_at` is ignored; a notification failure does not lose the stored state.
- OAG status parsing from a recorded fixture, including a multi-leg flight number and a diverted flight.
- Scheduler selection: window edges, terminal states, due and not-due, grouping of legs under one call.
- Job error paths: provider failure schedules the next check and returns success; an unexpected exception returns non-2xx.
- Internal routes reject callers without a valid Cloud Tasks token.
- A status commit queues no calendar push and leaves `Flight.updated_at` unchanged.

Frontend (Vitest): the chip and estimated-time rendering for each state, and the `flight_status` tag mapping, next to `features/flights/__tests__`.

Manual: run locally with `FLIGHT_JOB_DISPATCHER=inline` and a fake provider returning scripted statuses, and watch the card and notification update live in two browser sessions.

## 8. Open Items

These need an action outside the code, or a fact only a live call or OAG can supply.

1. **Live fixture.** One call to the Flight Info endpoint for a real upcoming flight with `Content=Status`, saved as a test fixture. It uses one of the 1,000 free monthly calls on the user's key, so it needs the product owner's go-ahead. It settles the unconfirmed field shapes in 4.2.
2. **OAG production terms.** The terms permit commercial use at each subscription level and define the Free Tier as a plan, but refer to a limitation and "caching restrictions" that are not in the public text. Ask OAG: does the free tier allow production use, is storing the latest status per flight acceptable (clause 4.1(e), derivative data), and is the footer note enough for attribution. The product owner contacts OAG.
3. **Realtime from a job.** Confirm the `Session` after-commit hook in `realtime/change_tracker.py` emits for a commit made inside a background job.
4. **OAG Alerts pricing.** Needed before the push work and before deciding plan gating.

## 9. Calls Made Without Your Say

Each can be overridden.

- **A separate `flight_statuses` table** instead of columns on `flights` (section 4.1). This deviates from the PR8 note.
- **Extract the shared job dispatchers** from calendar sync as a first refactor commit (section 4.6). Needs approval, because it touches calendar sync.
- Estimates for display only. Booked times are never overwritten.
- A gate assigned for the first time does not notify.
- "Back on schedule" notifies when a notified delay recovers.
- Poll cadence and the 48-hour window, as in 4.6.
- A `FLIGHT_TRACKING_ENABLED` kill switch, default off.
- The attribution and informational note on the flights panel.

## 10. Delivery Slices

Small logical commits, in dependency order. The implementation plan will detail them.

1. Extract the shared job dispatchers (if approved).
2. `OagClient` extraction, `FlightState`, `LegStatus`, `FlightStatusProvider`, the OAG status provider and its fixture tests.
3. `FlightStatus` model and migration.
4. `ChangeDetector` registry, the four detectors and `apply_status`.
5. Notification wording and delivery.
6. Scheduler route, poll job, settings, the realtime registration and a runbook.
7. `FlightSchema` status and the frontend types, tag mapping and card UI.
8. Marketing copy, after launch.
