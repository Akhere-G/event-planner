# Flight Tracking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show live status (state, estimated times, gate, terminal, carousel, diversion) on saved flights and notify every trip member when something material changes.

**Architecture:** A polling job asks OAG Flight Info v2 for each tracked flight number and hands every returned leg to one shared update step, `record_status`, which compares, stores in a new `flight_statuses` table, notifies and lets the existing realtime hook refresh open browsers. A later OAG push webhook calls the same `record_status`. Live status lives outside `flights` so calendar sync never pushes and `Flight.updated_at` never moves.

**Tech Stack:** Flask, SQLAlchemy, Marshmallow, Alembic, Cloud Tasks and Cloud Scheduler; React, TypeScript (strict), RTK Query, Tailwind v4, Vitest.

**Spec:** [_specs/flight_tracking_spec.md](../_specs/flight_tracking_spec.md). Mockups: [_specs/flight_tracking_mockups.html](../_specs/flight_tracking_mockups.html).

## Global Constraints

- Python: no list, dict, set or generator comprehensions (plain loops); type hints on every parameter and return; frozen dataclasses for data shapes; `StrEnum`; ruff E, F, W, B, C4, SIM, UP, RET, ERA, PIE, RUF at line length 88; no comments that restate code.
- Responses use `api_response(...)`. Internal routes use `@cloud_tasks_only`. Marshmallow validates every payload.
- TypeScript: strict, no `any`; no filter/map/flatMap chains beyond one simple call; semantic theme classes only (never a hardcoded colour); shared classes (`card`, `expense-chip` style) before new ones; date helpers from `utils/dateFormattors.ts`, and `formatFlightTime` for airport-local flight times.
- One vocabulary: trip, flight, notification. UI spelling is "Cancelled" (UK); the enum value is `canceled`.
- Booked `depart_at` and `arrive_at` are never written by tracking. A status commit never changes `Flight.updated_at` and never queues a Google push.
- Notify every `ItineraryUser` of the trip. Delay threshold 15 minutes. Tracking window 48 h before departure until `in_gate`, `canceled`, or booked arrival + 3 h.
- Cadence: more than 24 h before departure every 12 h; 6 to 24 h every 2 h; under 6 h every 20 min; after departure every 60 min.
- `FLIGHT_TRACKING_ENABLED` defaults off. The flights panel shows: "Flight status is provided by OAG and is informational. Check with your airline."
- **Migrations:** never run against the hosted Aiven database in `.env`. Use a fresh local MySQL and run upgrade, downgrade, upgrade. Tests run on in-memory SQLite.
- **Commits:** one small logical commit per task step marked Commit; never commit failing, dead or WIP code; no Claude or AI attribution anywhere; no `claude/*` branch. Work on a new branch off `main`, for example `feat/flight-tracking`.
- Frontend checks: `npm run lint`, `npm run build`, `npx vitest run`. Backend checks: `pytest`, `ruff check src tests`.

## Review Focus

Failure modes the spec implies that no task would otherwise test, most likely first.

1. **A flight number that flies several legs on one date** (a connection sharing a number): each saved leg is matched by departure and arrival IATA code, an unmatched leg is rescheduled not dropped, and one provider call serves them all. Pinned in Task 4 (parsing) and Task 10 (job).
2. **A flight deleted or a trip left between scheduling and the job running**: the job skips ids that no longer exist and never raises. Pinned in Task 10.
3. **Naive datetimes**: SQLite and MySQL return naive UTC values for `depart_at`, `arrive_at` and the stored estimates. Delay maths and window checks must treat naive as UTC. Pinned in Task 5 and Task 6.
4. **A trip with no members, or only the user who was removed**: zero recipients is a quiet no-op, not an error and not a lost status commit. Pinned in Task 8.
5. **Missing data from the provider** (no estimate, no gate, empty `statusDetails`, unknown `state` string): no delay is computed, nothing is notified, the card shows what it has, and an unknown state is a `FlightProviderError`, never a guess. Pinned in Task 4, Task 6 and Task 12.

Also pinned where they arise: tracking disabled or OAG unconfigured makes the scheduled route a successful no-op (Task 10); a redelivered Cloud Task applies nothing twice (Task 7).

---

## File Structure

**Backend (`event-planner-app-backend/`)**

| File | Responsibility |
| --- | --- |
| `src/background_jobs/dispatchers.py` (new) | Shared inline, thread and Cloud Tasks job dispatchers, parameterised by route and runner |
| `src/calendar_sync/jobs/dispatchers.py` | Keeps its public names as thin wrappers over the shared ones |
| `src/models/flight_status_model.py` (new) | `FlightState`, `FlightStatus` |
| `src/services/flight_providers/oag_client.py` (new) | The one OAG Flight Info HTTP call |
| `src/services/flight_providers/oag.py` | Schedule lookup, now on `OagClient` |
| `src/services/flight_providers/oag_status.py` (new) | `OagFlightStatusProvider` |
| `src/services/flight_providers/base.py` | Adds `LegStatus`, `FlightStatusProvider` |
| `src/flight_tracking/times.py` (new) | `as_utc`, `local_clock` |
| `src/flight_tracking/schedule.py` (new) | Window and cadence |
| `src/flight_tracking/snapshot.py` (new) | `FlightStatusSnapshot` |
| `src/flight_tracking/changes.py` (new) | `FlightChangeKind`, `FlightChange` |
| `src/flight_tracking/delay.py` (new) | `effective_delay_minutes` |
| `src/flight_tracking/detectors.py` (new) | `ChangeDetector`, four detectors, `detect_changes` |
| `src/flight_tracking/apply.py` (new) | `get_or_create_status`, `apply_status`, `defer_check` |
| `src/flight_tracking/notify.py` (new) | `notify_trip_members`, `record_status` |
| `src/flight_tracking/scheduler.py` (new) | `select_due_flights`, `group_flights`, `queue_due_polls` |
| `src/flight_tracking/jobs.py` (new) | `FlightTrackingJob`, `PollFlightStatusJob`, registry, dispatcher |
| `src/flight_tracking/settings.py` (new) | `is_tracking_enabled` |
| `src/routes/internal_flight_tracking_routes.py` (new) | `/scheduled` and `/jobs/<job_type>` |
| `src/realtime/change_tracker.py` | Registers `flight_status` |
| `src/schemas/flight_schema.py` | Dump-only nested `status` |
| `migrations/versions/<new>_added_flight_statuses.py` (new) | Table |
| `_plans/flight_tracking_runbook.md` (new, repo root) | Cloud Scheduler job and env |

**Frontend (`event-planner-app-frontend/src/`)**

| File | Responsibility |
| --- | --- |
| `features/flights/types.ts` | `FlightStatus`, `status` on `Flight` |
| `features/realtime/types.ts`, `entityTags.ts` | `flight_status` entity and tag |
| `features/flights/flightStatus.ts` (new) | `describeFlightStatus`, `effectiveDelayMinutes` |
| `features/flights/components/FlightStatusChip.tsx` (new) | The chip |
| `features/flights/components/FlightStatusDetails.tsx` (new) | Terminal, gate, carousel rows |
| `features/flights/components/SavedJourneyCard.tsx`, `SavedJourneyDetails.tsx`, `FlightsPanel.tsx` | Show it |
| `features/events/components/DayCard.tsx` | Chip on the day's flight row |
| `index.css` | `.status-chip` |

---

### Task 1: Share the job dispatchers

Behaviour-preserving refactor so flight tracking does not copy calendar sync's three dispatchers. Needs the product owner's approval (spec section 9); if refused, skip this task and Task 10 copies the three classes instead.

**Files:**
- Create: `src/background_jobs/__init__.py`, `src/background_jobs/dispatchers.py`
- Modify: `src/calendar_sync/jobs/dispatchers.py`
- Test: `tests/unit/background_jobs/test_dispatchers.py`; existing `tests/unit/calendar_sync/test_jobs.py` must keep passing

**Interfaces:**
- Produces, in `src/background_jobs/dispatchers.py`:
  - `class Job(Protocol)`: `job_type: ClassVar[str]`, `def to_payload(self) -> dict[str, Any]`
  - `JobRunner = Callable[[Job], None]`
  - `class InlineJobDispatcher(run: JobRunner)` with `dispatch(job: Job) -> None`
  - `class LocalThreadJobDispatcher(app: Flask, run: JobRunner)`, same `dispatch`
  - `class CloudTasksJobDispatcher(settings: CloudTasksSettings, route: str, client: Any | None = None)`, same `dispatch`; posts to `f"{settings.base_url}{route}/{job.job_type}"`
- `calendar_sync/jobs/dispatchers.py` keeps exporting `JOB_ROUTE`, `JobDispatcher`, `run_job`, `InlineJobDispatcher`, `LocalThreadJobDispatcher`, `CloudTasksJobDispatcher` (same constructor signatures as today) and `get_job_dispatcher`.

- [ ] **Step 1: Write the failing tests** in `tests/unit/background_jobs/test_dispatchers.py`, modelled on the dispatcher tests in `test_jobs.py`:
  - `test_inline_dispatcher_runs_the_job_with_the_runner`: `InlineJobDispatcher(ran.append).dispatch(job)` gives `ran == [job]`.
  - `test_cloud_tasks_dispatcher_posts_to_route_and_job_type`: with a `MagicMock` client, the created task URL is `f"{base}/api/internal/flight-tracking/jobs/poll-flight-status"` when route is `/api/internal/flight-tracking/jobs` and `job.job_type` is `poll-flight-status`.
  - `test_thread_dispatcher_runs_inside_an_app_context`: the runner sees `flask.has_app_context()` true (join the thread).
- [ ] **Step 2: Run** `pytest tests/unit/background_jobs -v`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the module by moving the three classes out of `calendar_sync/jobs/dispatchers.py` and replacing their direct calls to `run_job` and `JOB_ROUTE` with the injected `run` and `route`. Reduce the calendar module's classes to subclasses that supply `run_job` / `JOB_ROUTE`, so their names and constructors are unchanged.
- [ ] **Step 4: Run** `pytest tests/unit/background_jobs tests/unit/calendar_sync -v`. Expected: all PASS, with no edits to assertions in `test_jobs.py` (a patch target that moved may be repointed, never an assertion).
- [ ] **Step 5: Commit** `git add src/background_jobs src/calendar_sync/jobs/dispatchers.py tests/unit/background_jobs` with message "Share the background job dispatchers".

---

### Task 2: FlightStatus model and migration

**Files:**
- Create: `src/models/flight_status_model.py`, `migrations/versions/<rev>_added_flight_statuses.py`
- Modify: `src/models/__init__.py` (export `FlightStatus`, `FlightState`), `src/models/flight_model.py` (relationship), `tests/factories.py`
- Test: `tests/unit/models/test_flight_status_model.py`

**Interfaces:**
- Produces: `class FlightState(StrEnum)` with `SCHEDULED="scheduled"`, `OUT_GATE="out_gate"`, `IN_AIR="in_air"`, `LANDED="landed"`, `IN_GATE="in_gate"`, `CANCELED="canceled"`. `class FlightStatus(Base)` table `flight_statuses` with exactly the columns in spec 4.1; `Flight.status: Mapped[FlightStatus | None]` (`uselist=False`, `cascade="all, delete-orphan"`, `back_populates="flight"`); `FlightStatusFactory` (`flight` SubFactory, `state=FlightState.SCHEDULED`).

- [ ] **Step 1: Write the failing tests**
  - `test_status_defaults`: a saved row has `last_notified_delay_minutes == 0` and null estimates.
  - `test_one_status_per_flight`: a second `FlightStatus` for the same flight raises `IntegrityError` on flush.
  - `test_deleting_a_flight_deletes_its_status`.
  - `test_flight_status_is_not_audited`: `FlightStatus` has no `created_by_id` or `updated_by_id`.
- [ ] **Step 2: Run** `pytest tests/unit/models/test_flight_status_model.py -v`. Expected: FAIL, import error.
- [ ] **Step 3: Implement** the model in the repo's typed `Mapped[...]` style (see `flight_model.py`), `state` stored as `String(16)`. Add the factory.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Generate the migration on a fresh local MySQL** (never the `.env` database): point `DATABASE_URL` at a local MySQL, `flask db heads` to confirm `down_revision`, `flask db migrate -m "added flight statuses"`, review the file for the unique constraint on `flight_id`, the `ondelete="CASCADE"` foreign keys and the `next_check_at` index, then `flask db upgrade && flask db downgrade && flask db upgrade`. Expected: all three succeed.
- [ ] **Step 6: Commit** model, export, relationship, factory, tests as "Add the flight status model"; commit the migration alone as "Add the flight statuses migration".

---

### Task 3: Extract OagClient

Behaviour-preserving: the schedule lookup must behave exactly as before.

**Files:**
- Create: `src/services/flight_providers/oag_client.py`
- Modify: `src/services/flight_providers/oag.py`
- Test: `tests/unit/services/test_oag_flight_provider.py` stays green; new `tests/unit/services/test_oag_client.py`

**Interfaces:**
- Produces: `class OagClient(api_key: str | None = None)` with `is_configured() -> bool` and `get_flight_instances(airline: str, flight_number: str, departure_date: date, *, with_status: bool = False) -> list[dict[str, Any]]`. Raises `FlightProviderError("OAG request failed.")` exactly as `_request` does today. With `with_status=True` the query adds `Content=Status`. `API_URL`, `API_VERSION`, `MAX_LEGS`, `REQUEST_TIMEOUT_SECONDS` and `LEADING_DIGITS` move here.
- `OagFlightProvider.__init__(api_key=None)` unchanged; it holds an `OagClient`.

- [ ] **Step 1: Write the failing tests** in `test_oag_client.py` (patch `requests.get` as the existing OAG test does): `test_status_content_is_requested_only_when_asked` (params contain `"Content": "Status"` only when `with_status=True`), `test_http_error_becomes_a_provider_error`, `test_flight_number_suffix_is_not_sent` (`"117A"` sends `FlightNumber="117"`).
- [ ] **Step 2: Run** `pytest tests/unit/services/test_oag_client.py -v`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `OagClient` by moving the request code from `OagFlightProvider._request`; make `OagFlightProvider` delegate to it.
- [ ] **Step 4: Run** `pytest tests/unit/services -v`. Expected: PASS, existing OAG assertions untouched.
- [ ] **Step 5: Commit** "Extract the OAG client".

---

### Task 4: OAG status provider

**Files:**
- Modify: `src/services/flight_providers/base.py`, `factory.py`, `__init__.py`
- Create: `src/services/flight_providers/oag_status.py`
- Modify: `tests/fakes.py` (add `FakeFlightStatusProvider`)
- Test: `tests/unit/services/test_oag_status_provider.py`

**Interfaces:**
- Consumes: `OagClient.get_flight_instances(..., with_status=True)`; `FlightState` from Task 2.
- Produces in `base.py`: `LegStatus` (frozen dataclass, fields exactly as spec 4.2: `departure_airport`, `arrival_airport`, `state: FlightState`, `updated_at: datetime`, `estimated_depart_at`, `estimated_arrive_at`, `departure_terminal`, `departure_gate`, `arrival_terminal`, `arrival_gate`, `baggage_carousel`, `diverted_airport`, all optional ones default `None`); `class FlightStatusProvider(ABC)` with `name: str`, `is_configured() -> bool`, `get_statuses(airline: str, flight_number: str, departure_date: date) -> list[LegStatus]`. In `factory.py`: `FlightStatusProviderFactory.create_all() -> list[FlightStatusProvider]` with `PROVIDERS = [OagFlightStatusProvider]`. `OagFlightStatusProvider` in `oag_status.py`. `FakeFlightStatusProvider(statuses: list[LegStatus] | None = None, error: Exception | None = None)` in `tests/fakes.py`, recording its calls.

Field mapping is spec 4.2's table. Decisions the spec leaves open, settled here:
- The current entry of `statusDetails[]` is the one with the greatest `updatedAt`. A record with no `statusDetails` produces no `LegStatus`.
- Estimates: if `departure.estimatedTime.outGate` (or `arrival.estimatedTime.inGate`) is an object holding a UTC value, use it; otherwise fall back to the booked UTC time plus `outGateVariation` / `inGateVariation`, parsed with `^(-?)(?:(\d+)\.)?(\d{2}):(\d{2}):(\d{2})$`. Neither present means `None`.
- A `state` string outside the six known values raises `FlightProviderError`.
- `diversionAirport.iata` fills `diverted_airport`.

- [ ] **Step 1: Write the failing tests** with inline dict fixtures built from the OAG v2 reference (same style as `OAG_RESPONSE` in the schedule test; note in the file that they are constructed from the docs until the live fixture of spec 8.1 replaces them):
  - `test_scheduled_flight_maps_state_gates_and_times`
  - `test_delay_comes_from_the_estimated_time`
  - `test_delay_falls_back_to_variation_when_only_a_clock_time_is_given` (variation `"0.00:40:00"` gives booked + 40 min; `"-0.00:10:00"` gives booked − 10 min)
  - `test_cancelled_flight` (state `Canceled`)
  - `test_diverted_flight_has_the_diversion_airport`
  - `test_each_leg_of_a_multi_leg_flight_number_is_returned_with_its_airports`
  - `test_latest_status_entry_wins`
  - `test_record_without_status_details_is_skipped`
  - `test_unknown_state_raises_flight_provider_error`
  - `test_request_asks_for_status_content` (patched `requests.get` params include `Content=Status`)
- [ ] **Step 2: Run** `pytest tests/unit/services/test_oag_status_provider.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement** `LegStatus`, `FlightStatusProvider`, `OagFlightStatusProvider`, the factory and exports; wrap `KeyError`/`TypeError`/`ValueError` as `FlightProviderError("OAG returned an unexpected response.")` like the schedule provider.
- [ ] **Step 4: Run** `pytest tests/unit/services -v`. Expected: PASS.
- [ ] **Step 5: Commit** "Add the OAG flight status provider".

---

### Task 5: Time helpers and tracking schedule

**Files:**
- Create: `src/flight_tracking/__init__.py`, `times.py`, `schedule.py`
- Test: `tests/unit/flight_tracking/test_times.py`, `test_schedule.py`

**Interfaces:**
- Produces: `as_utc(value: datetime) -> datetime` (naive means UTC); `local_clock(value: datetime, airport: Airport) -> str` ("HH:mm" in the airport's timezone, UTC if the zone is unknown); in `schedule.py`: `TRACKING_LEAD = timedelta(hours=48)`, `TRACKING_TAIL = timedelta(hours=3)`, `is_tracked(flight: Flight, now: datetime) -> bool`, `next_check_after(flight: Flight, state: FlightState, now: datetime) -> datetime | None`.

Behaviour: `is_tracked` is true from `depart_at - 48 h` up to `arrive_at + 3 h`. `next_check_after` returns `None` when state is `in_gate` or `canceled` or `now` is past `arrive_at + 3 h`; otherwise `now` plus the cadence interval chosen from time to departure (`now >= depart_at` means 60 min).

- [ ] **Step 1: Write the failing tests**
  - `test_naive_datetimes_are_utc`.
  - `test_local_clock_uses_the_airport_timezone` (LHR/JFK across a DST boundary) and `test_local_clock_falls_back_to_utc_for_an_unknown_zone`.
  - `test_is_tracked_window_edges`: 48 h before is tracked, 48 h 1 min before is not, arrival + 3 h is tracked, arrival + 3 h 1 min is not.
  - `test_cadence`, table-driven on hours to departure: 72 h gives +12 h; 24 h gives +2 h (boundary belongs to the 6–24 h band); 6 h gives +20 min; 5 h gives +20 min; departed 1 h ago gives +60 min.
  - `test_finished_states_stop_tracking` (`in_gate`, `canceled` return `None`) and `test_past_the_tail_stops_tracking`.
  - `test_cadence_with_naive_flight_times`.
- [ ] **Step 2: Run** `pytest tests/unit/flight_tracking -v`. Expected: FAIL.
- [ ] **Step 3: Implement** the three functions. Keep intervals as named constants in `schedule.py` so they can be tuned.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** "Add the flight tracking window and cadence".

---

### Task 6: Change detectors

**Files:**
- Create: `src/flight_tracking/snapshot.py`, `changes.py`, `delay.py`, `detectors.py`, `labels.py`
- Test: `tests/unit/flight_tracking/test_detectors.py`

**Interfaces:**
- Consumes: `as_utc`, `local_clock` (Task 5); `FlightStatus`, `FlightState`.
- Produces:
  - `FlightStatusSnapshot` (frozen dataclass: `state`, `estimated_depart_at`, `estimated_arrive_at`, `departure_terminal`, `departure_gate`, `arrival_terminal`, `arrival_gate`, `baggage_carousel`, `diverted_airport: str | None` (IATA), `last_notified_delay_minutes: int`); `FlightStatusSnapshot.of(status: FlightStatus | None) -> FlightStatusSnapshot` (None gives state `scheduled`, everything else empty, 0).
  - `FlightChangeKind(StrEnum)`: `CANCELLED`, `DIVERTED`, `DELAYED`, `BACK_ON_SCHEDULE`, `GATE_CHANGED`. `FlightChange` (frozen: `kind`, `title: str`, `message: str`).
  - `DELAY_THRESHOLD_MINUTES = 15`; `effective_delay_minutes(status: FlightStatusSnapshot, flight: Flight) -> int`: the delay in whole minutes if it is at least 15, else 0; measured on departure while `state == scheduled`, on arrival after; 0 when the matching estimate is `None`.
  - `flight_label(flight: Flight) -> str` ("BA117 LHR → LIS").
  - `class ChangeDetector(ABC)` with `detect(self, previous: FlightStatusSnapshot, new: FlightStatusSnapshot, flight: Flight) -> FlightChange | None`; `CancellationDetector`, `DiversionDetector`, `DelayDetector`, `GateChangeDetector`; `CHANGE_DETECTORS: list[ChangeDetector]`; `detect_changes(previous, new, flight) -> list[FlightChange]`.

Fixed copy (title / message), `label` is `flight_label`, times are `local_clock`:
- Cancelled: "Flight cancelled" / "{label} has been cancelled."
- Diverted: "Flight diverted" / "{label} is diverted to {IATA}."
- Delayed: "Flight delayed" / "{label} is delayed by {delay}. Estimated departure {HH:mm} (booked {HH:mm})." Arrival phase says "Estimated arrival". `{delay}` is "40 min" under an hour, else "1 h 05 min".
- Back on schedule: "Flight back on schedule" / "{label} is no longer delayed."
- Gate: "Gate or terminal change" / "{label}: departure gate A12 → B4." One sentence per changed field ("departure terminal", "arrival gate", "arrival terminal"), joined with a space.

Delay rule: fire when `abs(effective_new - previous.last_notified_delay_minutes) >= 15`; kind is `BACK_ON_SCHEDULE` when `effective_new == 0`, else `DELAYED`. Gate rule: only non-empty to a different non-empty value.

- [ ] **Step 1: Write the failing tests**, table-driven:
  - Delay hysteresis from spec section 7, as a sequence of statuses against a flight booked 08:00: 20 min notifies, 25 min after that does not, 40 min notifies, 10 min after that notifies back on schedule, 10 min again does not.
  - `test_delay_uses_departure_until_out_gate_then_arrival`.
  - `test_missing_estimate_is_no_delay` and `test_naive_estimates_are_read_as_utc`.
  - `test_cancellation_fires_once` (cancelled to cancelled does not).
  - `test_diversion_fires_when_set_or_changed_not_when_unchanged`.
  - `test_first_gate_assignment_is_silent`, `test_gate_change_fires`, `test_gate_cleared_is_silent`, `test_terminal_and_gate_change_combine_into_one_change`.
  - `test_detect_changes_returns_every_detector_that_fires` and `test_message_wording` for each kind.
- [ ] **Step 2: Run** `pytest tests/unit/flight_tracking/test_detectors.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement** the modules. New kinds are new classes appended to `CHANGE_DETECTORS`, never `if` branches in one detector.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** "Detect material flight changes".

---

### Task 7: Apply a status update

**Files:**
- Create: `src/flight_tracking/apply.py`
- Test: `tests/unit/flight_tracking/test_apply.py`

**Interfaces:**
- Consumes: `LegStatus`, `FlightStatus`, `FlightStatusSnapshot.of`, `detect_changes`, `effective_delay_minutes`, `next_check_after`, `get_or_create_airport` from `src/services/flight_service.py`.
- Produces: `get_or_create_status(flight: Flight, now: datetime) -> FlightStatus` (adds a `scheduled` row with `next_check_at=now`); `apply_status(flight: Flight, leg: LegStatus, now: datetime) -> list[FlightChange]`; `defer_check(flight: Flight, now: datetime) -> None`.

`apply_status` is spec 4.3 steps 1 to 5. When `leg.updated_at` is not newer than `provider_updated_at`, only `checked_at` and `next_check_at` change and the list is empty. After detection it sets `last_notified_delay_minutes = effective_delay_minutes(new snapshot, flight)` when the list holds a `DELAYED` or `BACK_ON_SCHEDULE` change, sets `next_check_at = next_check_after(flight, leg.state, now)`, resolves `diverted_airport` to `diverted_airport_id` through `get_or_create_airport`, and commits once. `defer_check` creates the row if missing and sets `checked_at=now` and `next_check_at=next_check_after(flight, current state, now)`; it leaves status values untouched. Neither touches `Flight`.

- [ ] **Step 1: Write the failing tests**
  - `test_first_update_creates_the_row_and_reports_changes`.
  - `test_same_update_twice_reports_changes_once`.
  - `test_older_provider_update_is_ignored_but_rescheduled`.
  - `test_delay_threshold_is_remembered_across_updates` (feeds `apply_status` the 20/25/40/10 sequence and expects `[1, 0, 1, 1]` changes).
  - `test_applying_a_status_leaves_the_flight_untouched`: `flight.updated_at` and `flight.depart_at` equal their values before.
  - `test_finished_state_ends_tracking` (`in_gate` leaves `next_check_at` null).
  - `test_defer_check_creates_a_row_and_does_not_change_status_values`.
  - `test_diversion_stores_the_airport`.
- [ ] **Step 2: Run** `pytest tests/unit/flight_tracking/test_apply.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement** the three functions.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** "Apply flight status updates".

---

### Task 8: Notify trip members

**Files:**
- Create: `src/flight_tracking/notify.py`
- Test: `tests/unit/flight_tracking/test_notify.py`

**Interfaces:**
- Consumes: `send_push_notifications_bulk(user_ids: list[int], title: str, message: str, link_url: str | None) -> list[Notification]`, `ItineraryUser`, `apply_status`, `defer_check`.
- Produces: `notify_trip_members(flight: Flight, changes: list[FlightChange]) -> None`; `record_status(flight: Flight, leg: LegStatus, now: datetime) -> None`, the shared update step that a poll job now and a webhook later both call.

`notify_trip_members` does nothing for an empty list. One change keeps its own title and message; several become title "Flight update" and their messages joined by a space. Recipients are all `ItineraryUser.user_id` for `flight.itinerary_id`; link is `f"/trips/{flight.itinerary_id}"`. `record_status` calls `apply_status`, then `notify_trip_members` inside `try/except Exception` that logs with `logger.exception` and does not re-raise, so the stored state survives a failed notification.

- [ ] **Step 1: Write the failing tests** (patch `send_push_notifications_bulk` in `notify`'s namespace):
  - `test_every_member_is_notified_once_with_the_trip_link`.
  - `test_several_changes_make_one_notification`.
  - `test_no_changes_send_nothing`.
  - `test_a_trip_without_members_sends_nothing_and_does_not_fail`.
  - `test_record_status_commits_state_before_notifying`: the sender raises, `record_status` returns normally, the status row holds the new state, and applying the same leg again does not send again.
  - `test_record_status_twice_notifies_once`.
- [ ] **Step 2: Run** `pytest tests/unit/flight_tracking/test_notify.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement** both functions.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** "Notify trip members of flight changes".

---

### Task 9: Realtime registration and calendar isolation

**Files:**
- Modify: `src/realtime/change_tracker.py`
- Test: `tests/unit/realtime/test_change_tracker.py` (extend, following its existing pattern)

**Interfaces:**
- Produces: `FlightStatus` tracked as entity `"flight_status"`, trip resolved through its flight's `itinerary_id`. The frontend (Task 11) must handle this exact string.

- [ ] **Step 1: Write the failing tests**
  - `test_flight_status_commit_emits_a_trip_change`: committing a new `FlightStatus` outside any request context records an `EntityChange` with entity `"flight_status"` for the flight's trip. This settles spec open item 3 for the code path; if the hook does not fire outside a request, fix `change_tracker.py` so it does and say so in the commit.
  - `test_flight_status_has_no_calendar_mapper`: `has_mapper("flight_status")` is false.
  - `test_status_commit_does_not_queue_a_calendar_push`: with the calendar listener registered and a linked `TripCalendar`, a `record_status` commit queues no job and leaves `flight.updated_at` unchanged.
- [ ] **Step 2: Run** `pytest tests/unit/realtime/test_change_tracker.py -v`. Expected: first test FAILS.
- [ ] **Step 3: Implement** a `_flight_status_itinerary_id(session, obj)` resolver beside the existing ones and one `register_tracked_model(FlightStatus, "flight_status", _flight_status_itinerary_id)` line in `register_default_models`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** "Track flight status changes in realtime".

---

### Task 10: Scheduler, poll job and internal routes

**Files:**
- Create: `src/flight_tracking/settings.py`, `scheduler.py`, `jobs.py`, `src/routes/internal_flight_tracking_routes.py`
- Modify: `src/__init__.py` (import and register the blueprint at `url_prefix="/api/internal/flight-tracking"`, next to `internal_calendar_bp`), `src/routes/__init__.py` if blueprints are exported there, `src/exceptions.py` (add `UnknownFlightTrackingJobTypeError` mirroring `UnknownCalendarJobTypeError`)
- Test: `tests/unit/flight_tracking/test_scheduler.py`, `test_jobs.py`; `tests/functions/routes/test_internal_flight_tracking_routes.py`

**Interfaces:**
- Consumes: `is_tracked`, `record_status`, `defer_check`, `FlightStatusProviderFactory`, `_local_departure_date` (from `flight_service`, as spec 4.6 says), Task 1's shared dispatchers, `cloud_tasks_only`.
- Produces:
  - `is_tracking_enabled() -> bool` (`FLIGHT_TRACKING_ENABLED` is `"true"` or `"1"`, case-insensitive).
  - `FlightGroup` (frozen: `airline: str`, `flight_number: str`, `departure_date: date`, `flight_ids: tuple[int, ...]`); `select_due_flights(now: datetime) -> list[Flight]`; `group_flights(flights: list[Flight]) -> list[FlightGroup]`; `queue_due_polls(now: datetime) -> int` (number of jobs queued).
  - `FlightTrackingJob(ABC)` with `job_type: ClassVar[str]`, `payload_schema: ClassVar[type[Schema]]`, `run() -> None`, `to_payload()`, `from_payload()` (same shape as `CalendarJob`); `PollFlightStatusJob(airline: str, flight_number: str, departure_date: date, flight_ids: list[int])` with `job_type = "poll-flight-status"`; `get_flight_job_class(job_type: str)`; `run_flight_job(job) -> None`; `get_flight_job_dispatcher()` using extension key `"flight_job_dispatcher"`, env `FLIGHT_JOB_DISPATCHER`, route `"/api/internal/flight-tracking/jobs"`.
  - Routes: `POST /scheduled` returns `api_response(success=True, data={"jobs_queued": n})`; `POST /jobs/<job_type>` runs the job.

Selection: flights with `depart_at <= now + 48 h` and `arrive_at + 3 h >= now` that have no `FlightStatus` row, or a row whose `next_check_at` is not null and `<= now`. Grouping key is `(airline, flight_number, local departure date)`.

`PollFlightStatusJob.run`: load flights by `flight_ids` (missing ids are skipped); if no provider is configured, return; call `get_statuses` once; on `FlightProviderError` log and `defer_check` every flight; otherwise for each flight match the leg whose `departure_airport` and `arrival_airport` equal the flight's airport codes, `record_status` it, and `defer_check` any flight with no matching leg. Any other exception propagates (route answers non-2xx and Cloud Tasks redelivers). When `is_tracking_enabled()` is false, both routes return success and do nothing.

- [ ] **Step 1: Write the failing tests**
  - Scheduler: `test_flight_without_status_row_is_due`, `test_due_and_not_due_by_next_check_at`, `test_finished_flight_is_not_selected` (`next_check_at` null), `test_window_edges_are_respected`, `test_legs_sharing_a_flight_number_make_one_group`, `test_same_number_on_different_local_dates_make_two_groups`, `test_queue_due_polls_dispatches_one_job_per_group` (inline dispatcher with a recording runner).
  - Job (using `FakeFlightStatusProvider` patched into `FlightStatusProviderFactory.PROVIDERS`): `test_each_returned_leg_is_recorded_once_per_matching_flight`, `test_multi_leg_flight_number_costs_one_provider_call`, `test_unmatched_flight_is_rescheduled_not_dropped`, `test_provider_error_reschedules_every_flight_and_returns_normally`, `test_unexpected_exception_propagates`, `test_deleted_flight_ids_are_skipped`, `test_no_configured_provider_does_nothing`, `test_payload_round_trips`.
  - Routes: `test_scheduled_requires_a_queue_token` (401 without), `test_job_route_requires_a_queue_token`, `test_unknown_job_type_is_404`, `test_malformed_payload_is_400`, `test_disabled_tracking_queues_and_runs_nothing`, `test_scheduled_queues_due_polls_when_enabled` (use the `claims` fixture and `AUTHORISED` header pattern from `test_internal_calendar_routes.py`).
- [ ] **Step 2: Run** `pytest tests/unit/flight_tracking tests/functions/routes/test_internal_flight_tracking_routes.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement** the modules and register the blueprint.
- [ ] **Step 4: Run** the same command, then the full backend suite `pytest` and `ruff check src tests`. Expected: PASS, no new lint.
- [ ] **Step 5: Commit** the scheduler with its tests as "Select and group flights due for a status check"; the job, dispatcher and routes as "Poll flight status in background jobs".

---

### Task 11: Expose status on the API

**Files:**
- Modify: `src/schemas/flight_schema.py`
- Create: `FlightStatusSchema` in `src/schemas/flight_status_schema.py`
- Test: `tests/unit/schemas/test_flight_schema.py` (extend, or create beside the existing schema tests)

**Interfaces:**
- Produces: `FlightStatusSchema` dumping `state`, `estimated_depart_at`, `estimated_arrive_at`, `departure_terminal`, `departure_gate`, `arrival_terminal`, `arrival_gate`, `baggage_carousel`, `diverted_airport` (IATA string or null), `checked_at`, with datetimes as UTC ISO `Z` strings (reuse `_utc_iso`'s convention, extracting it if a second use needs it); `FlightSchema.status = fields.Nested(FlightStatusSchema, dump_only=True, allow_none=True)`. The camelCase keys the frontend reads (`estimatedDepartAt` and so on) follow whatever `BaseSchema` already does for the other fields.

- [ ] **Step 1: Write the failing tests**: `test_flight_without_status_dumps_status_null`; `test_flight_with_status_dumps_every_field_with_utc_z_times`; `test_naive_stored_times_are_dumped_as_utc`; `test_status_is_dump_only` (loading `{"status": {...}}` is rejected or ignored like the other dump-only fields).
- [ ] **Step 2: Run** `pytest tests/unit/schemas -v`. Expected: FAIL.
- [ ] **Step 3: Implement** the schema and the nested field.
- [ ] **Step 4: Run** `pytest tests/unit/schemas tests/functions -v`. Expected: PASS, existing flight route tests unchanged.
- [ ] **Step 5: Commit** "Return live status with saved flights".

---

### Task 12: Frontend types, realtime tag and status helpers

**Files:**
- Modify: `features/flights/types.ts`, `features/realtime/types.ts`, `features/realtime/entityTags.ts`, `features/flights/__tests__/fixtures.ts`
- Create: `features/flights/flightStatus.ts`
- Test: `features/realtime/__tests__/entityTags.test.ts` (extend), `features/flights/__tests__/flightStatus.test.ts`

**Interfaces:**
- Produces:
  - `type FlightState = "scheduled" | "out_gate" | "in_air" | "landed" | "in_gate" | "canceled"`; `interface FlightStatus { state: FlightState; estimatedDepartAt: string | null; estimatedArriveAt: string | null; departureTerminal: string | null; departureGate: string | null; arrivalTerminal: string | null; arrivalGate: string | null; baggageCarousel: string | null; divertedAirport: string | null; checkedAt: string | null }`; `Flight.status?: FlightStatus | null`. `savedFlight(...)` fixture defaults `status: null`.
  - `"flight_status"` added to `TripEntity`; `TRIP_ENTITY_TAGS.flight_status = (tripId) => [{ type: "Flights", id: tripId }]`.
  - `type StatusTone = "neutral" | "warning" | "error" | "success"`; `interface StatusView { label: string; tone: StatusTone; delayMinutes: number }`; `effectiveDelayMinutes(flight: Flight): number` (same rule as the backend: 15 minute threshold, departure delay while `scheduled`, arrival delay after, 0 with no estimate); `describeFlightStatus(flight: Flight): StatusView | null` (null when `status` is null).

Fixed copy for `describeFlightStatus` (new UI copy, to be reported as such):

| Situation | label | tone |
| --- | --- | --- |
| `canceled` | `Cancelled` | error |
| `divertedAirport` set | `Diverted` | error |
| `scheduled`, delay under 15 | `On time` | neutral |
| `scheduled`, delay 15 or more | `Delayed 40m` | warning |
| `out_gate`, `in_air`, delay under 15 | `Left gate`, `In air` | neutral |
| `out_gate`, `in_air`, delay 15 or more | `Left gate · 40m late`, `In air · 40m late` | warning |
| `landed` | `Landed` | success |
| `in_gate` | `Arrived` | success |

Delay text is `formatDuration` minus its padding: use `40m` under an hour and `1h 05m` from an hour, via the existing `formatDuration` in `features/flights/utils.ts`.

- [ ] **Step 1: Write the failing tests**
  - `entityTags.test.ts`: `maps flight status to the trip's flights tag` expects `entitiesToTags(["flight_status"], 7)` to equal `[{ type: "Flights", id: 7 }]`, and `["flight", "flight_status"]` dedupes to one tag.
  - `flightStatus.test.ts`: one test per table row; `returns null without a status`; `ignores a delay under 15 minutes`; `uses arrival delay once the flight has left the gate`; `no estimate means no delay`.
- [ ] **Step 2: Run** `npx vitest run features/realtime features/flights/__tests__/flightStatus.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the types, tag entry and helpers. Prefer a lookup table keyed by state over an `if` chain; one plain `if` for the diversion and delay overrides is fine.
- [ ] **Step 4: Run** the same command, then `npm run lint` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** "Add flight status types and realtime tag"; commit `flightStatus.ts` with its test as "Describe a flight's live status".

---

### Task 13: Status on the flight card and day card

**Files:**
- Create: `features/flights/components/FlightStatusChip.tsx`, `FlightStatusDetails.tsx`
- Modify: `index.css`, `features/flights/components/SavedJourneyCard.tsx`, `SavedJourneyDetails.tsx`, `FlightsPanel.tsx`, `features/events/components/DayCard.tsx`
- Test: `features/flights/__tests__/FlightStatusChip.test.tsx`, extend `features/flights/__tests__/FlightsPanel.test.tsx`, `features/events/__tests__` for the day row

**Interfaces:**
- Consumes: `describeFlightStatus`, `formatFlightTime`, `Flight`, `Trip`.
- Produces: `FlightStatusChip({ flight }: { flight: Flight })` renders nothing when `describeFlightStatus` is null; `FlightStatusDetails({ flight }: { flight: Flight })` renders only the rows that have a value.

UI pattern (from the existing code, see mockups): the chip follows `.expense-chip` (`inline-flex items-center gap-2 rounded-lg border bg-X/10 text-X px-3 py-1.5 text-sm font-semibold`, with an `/30` border). Add `.status-chip` to `index.css` in `@layer components` with tone variants selected by a `data-tone` attribute (`neutral`: `border-surface-border bg-surface-muted text-text-secondary`; `warning`: `border-warning/40 bg-warning/10 text-warning`; `error`: `border-error/30 bg-error/10 text-error`; `success`: `border-success/30 bg-success/10 text-success`), so no component hardcodes a colour. On the day card row the chip uses `btn-sm`-scale padding (`px-2 py-0.5 text-xs`).

Where it goes:
- `SavedJourneyCard`: for a direct flight, the chip sits first in the "luggage / expense / book" row. For a connection, one chip per leg appears in `SavedJourneyDetails` instead, in each `Hop` beside the duration, and the card header shows the worst leg (error before warning before neutral). When `status.estimatedDepartAt` or `estimatedArriveAt` differs from the booked time by 15 minutes or more, the `Endpoint` shows the booked time unchanged with `Est. HH:mm` underneath it as small `text-xs text-warning tabular-nums`; the estimate uses `formatFlightTime(estimate, timezone)`.
- `SavedJourneyDetails`: under each `Stop`, a `FlightStatusDetails` line (`text-[13px] text-text-secondary`) such as `Terminal 5 · Gate B4` or `Carousel 7`; a diversion adds `Diverted to {code}` in `text-error`.
- `DayCard`: the existing flight row gets the chip after the departs/arrives text. The row's text and the calendar entry keep the booked time.
- `FlightsPanel`: below the list, one `text-xs text-text-secondary` line with the OAG note, shown only when at least one flight has a status.

- [ ] **Step 1: Write the failing tests**
  - `FlightStatusChip.test.tsx`: renders `On time`, `Delayed 40m`, `Cancelled`, `Diverted`, `Landed` with `data-tone` `neutral`, `warning`, `error`, `error`, `success`; renders nothing for `status: null`.
  - `FlightsPanel.test.tsx`: a saved flight from the `savedFlight` fixture (booked 08:10Z, shown as `09:10` in Europe/London) with an estimate 40 minutes later shows `Delayed 40m`, the booked `09:10` and `Est. 09:50` beneath it; a flight with `status: null` shows no chip and no OAG note; the OAG note appears when any flight has a status; a connection shows the worst leg's chip in the header.
  - DayCard: the flight row shows the chip and still shows `departs 08:10`.
  - `FlightStatusDetails`: shows gate and terminal when present, omits the row when all are null, shows `Diverted to AMS` for a diversion.
- [ ] **Step 2: Run** `npx vitest run features/flights features/events`. Expected: FAIL.
- [ ] **Step 3: Implement** the components, `.status-chip`, and the card, details, panel and day-card edits. Use `data-testid="flight-status"` on the chip. No new mutation, toast, route or guard.
- [ ] **Step 4: Run** `npx vitest run`, `npm run lint`, `npm run build`. Expected: PASS. Then run the app against the fake provider (Task 14) and look at it in the browser pane in light, dark and two non-default themes.
- [ ] **Step 5: Commit** the chip and CSS as "Add the flight status chip"; the card, details and day card as "Show live status on flights"; the panel note as "Credit OAG on the flights panel".

---

### Task 14: Configuration, runbook and manual check

**Files:**
- Create: `_plans/flight_tracking_runbook.md`
- Modify: `.env.example` (or the repo's equivalent), if one exists

- [ ] **Step 1: Document** `FLIGHT_TRACKING_ENABLED`, `FLIGHT_JOB_DISPATCHER`, `OAG_API_KEY`, the Cloud Scheduler job (every 10 minutes, `POST {SERVICE_BASE_URL}/api/internal/flight-tracking/scheduled`, OIDC with the existing service account), the expected call budget (about 32 calls per flight, about 31 flights per month on the free tier), and how to switch tracking off. Mirror the layout of `_plans/google_calendar_sync_runbook.md`.
- [ ] **Step 2: Manual check** against a local fake: run with `FLIGHT_TRACKING_ENABLED=true FLIGHT_JOB_DISPATCHER=inline`, a local MySQL or SQLite dev database (not the hosted one), `FakeFlightStatusProvider`-style scripted statuses, and two browser sessions on the same trip. Walk: on time, a 40 minute delay, a gate change, recovery, a cancellation. Expected: the chip and estimate update in both sessions without a refresh; the bell shows one notification per material change and none for a repeated update.
- [ ] **Step 3: Commit** the runbook as "Document flight tracking operations".

---

## Not in this plan

- **Live OAG fixture** (spec 8.1): one real call with `Content=Status`, then replace the constructed fixtures in Task 4. Needs the product owner's go-ahead because it spends one of 1,000 free monthly calls.
- **OAG production terms** and **Alerts pricing** (spec 8.2, 8.4): the product owner's to ask. Keep `FLIGHT_TRACKING_ENABLED` off in production until answered.
- **Marketing copy** (spec 6): after launch only.
- **Webhook push, AI re-planning, plan gating, a second provider**: out of scope by the spec.

## Self-review

- **Spec coverage:** 4.1 Task 2; 4.2 Tasks 3 and 4; 4.3 Tasks 6 and 7; 4.4 Task 8; 4.5 Task 9; 4.6 Tasks 1, 5 and 10; 4.7 Tasks 10 and 14; 4.8 Task 11; 5 Tasks 12 and 13; 7 spread across tests; 9 flagged in Task 1. Section 6 and section 8 are listed under Not in this plan.
- **Type consistency:** `FlightState`, `LegStatus`, `FlightStatusSnapshot`, `FlightChange`, `FlightGroup`, `record_status`, `apply_status`, `defer_check`, `next_check_after`, `effective_delay_minutes` and `flight_label` keep one spelling across tasks. The entity string is `flight_status` in Tasks 9 and 12.
- **Decisions the spec left open and this plan settles:** current `statusDetails` entry is the latest `updatedAt`; estimate fallback regex; notification and chip copy; worst-leg chip on a connection; `defer_check` creates a row so an outage cannot make a flight permanently "due".
