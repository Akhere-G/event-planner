# TripTrack Timezone Migration & Date/Time Handling

## Objective

Migrate TripTrack from timezone-naive datetimes to a consistent timezone-aware architecture.

### Target architecture

* Every `Trip/Itinerary` stores an IANA timezone, e.g. `Europe/London`, `Asia/Tokyo`, `America/New_York`.
* The backend determines the trip timezone when the trip is created by calling a timezone API using the trip destination's coordinates.
* The same timezone lookup function must be reusable by a one-off backfill script for existing trips.
* The frontend treats event `start` and `end` datetimes as being in the **trip's timezone**.
* The Redux layer converts API UTC datetimes → trip timezone when storing/using them.
* When creating/editing events, the Redux create/edit functions convert trip-local datetimes → UTC before sending them to the backend.
* The backend API accepts and returns timezone-aware UTC ISO-8601 strings.
* PostgreSQL stores datetime values as timezone-aware UTC timestamps.
* Notifications/Cloud Tasks/Celery operate entirely in UTC.

### Core invariant

```text
Trip timezone
     ↓
Frontend displays/edits dates in trip timezone
     ↓
Redux converts trip-local → UTC
     ↓
Backend/API receives UTC
     ↓
Database stores UTC
     ↓
Notifications use UTC
```

---

# Phase 1 — Investigate Existing Implementation

Before changing code, inspect the existing patterns and identify:

### Backend

* Trip/Itinerary model
* Event model
* Event create/update routes
* Event Marshmallow schemas
* Trip creation service/route
* Existing destination/geocoding implementation
* Existing latitude/longitude fields
* Existing datetime serialisation/deserialisation
* Notification scheduling code
* Existing migrations
* Existing tests for trips/events

### Frontend

* Event Redux slice/state
* Event RTK Query endpoints
* Event create mutation
* Event edit mutation
* Event forms
* Existing date helpers in `src/utils/dateFormattors.ts`
* How event dates are currently parsed and displayed
* How trip destination/coordinates are represented in Redux
* Existing TypeScript types/interfaces for Trip and Event

Follow existing project patterns. Do not introduce a new date abstraction if the existing date helpers can be extended.

---

# Phase 2 — Choose Timezone API

Implement a backend service responsible for determining an IANA timezone from a trip destination's coordinates.

## Preferred API

Use the **Google Maps Time Zone API** if the project already has Google Maps infrastructure/API credentials.

Endpoint:

```text
https://maps.googleapis.com/maps/api/timezone/json
```

Parameters:

```text
location={latitude},{longitude}
timestamp={unix_timestamp}
key={GOOGLE_MAPS_API_KEY}
```

Example:

```text
https://maps.googleapis.com/maps/api/timezone/json?location=35.6762,139.6503&timestamp=...&key=...
```

The API returns a timezone ID such as:

```json
{
  "dstOffset": 0,
  "rawOffset": 32400,
  "status": "OK",
  "timeZoneId": "Asia/Tokyo",
  "timeZoneName": "Japan Standard Time"
}
```

### Important

Use the returned:

```text
timeZoneId
```

not:

```text
rawOffset
dstOffset
timeZoneName
```

The database must store:

```text
Asia/Tokyo
```

rather than:

```text
+09:00
```

### Timestamp passed to Google

The API requires a Unix timestamp and the result can depend on the requested timestamp because of daylight saving rules.

Use a sensible timestamp representing the trip, preferably the trip start date if available. If the trip has no date yet, use the current timestamp.

Do not hardcode timezone offsets.

---

# Phase 3 — Backend Timezone Service

Create/reuse an appropriate backend service following existing project conventions.

Example conceptual interface:

```python
def get_timezone_for_coordinates(
    latitude: float,
    longitude: float,
    timestamp: int,
) -> str:
    """
    Return an IANA timezone ID such as 'Europe/London'.
    """
```

Responsibilities:

1. Validate latitude/longitude.
2. Call Google Maps Time Zone API.
3. Handle API/network errors using the project's existing exception patterns.
4. Verify Google returns `status == "OK"`.
5. Return `timeZoneId`.
6. Never return a UTC offset as the timezone.
7. Do not duplicate this API logic elsewhere.

If the project already has a Google Maps service/client, extend it instead of creating another HTTP client.

Store the Google API key in an environment variable. Never hardcode it.

Example:

```text
GOOGLE_MAPS_API_KEY
```

Follow the project's existing configuration/environment-variable pattern.

---

# Phase 4 — Add Trip Timezone

Add a `timezone` field to the Trip/Itinerary model:

```python
timezone = db.Column(
    db.String(64),
    nullable=True,
)
```

Initially nullable so existing records can be backfilled.

The final state should be:

```python
timezone = db.Column(
    db.String(64),
    nullable=False,
)
```

Use an IANA timezone ID.

Examples:

```text
Europe/London
Europe/Paris
Asia/Tokyo
Asia/Seoul
Asia/Bangkok
America/New_York
```

---

# Phase 5 — Trip Creation

When a trip is created:

1. Validate the destination.
2. Obtain the destination latitude/longitude using the existing destination/geocoding flow.
3. Call the shared timezone service.
4. Save the returned IANA timezone on the trip.

Conceptually:

```python
timezone = get_timezone_for_coordinates(
    latitude=destination.latitude,
    longitude=destination.longitude,
    timestamp=trip_timestamp,
)

itinerary.timezone = timezone
```

Do not make the frontend responsible for determining the authoritative trip timezone.

The frontend may display/use the timezone returned by the backend, but the backend is the source of truth.

---

# Phase 6 — Backfill Existing Trips

Create a **one-off script** that reuses the exact same timezone lookup function used during trip creation.

Example:

```text
scripts/backfill_trip_timezones.py
```

The script should:

1. Query trips where `timezone IS NULL`.
2. Ensure each trip has destination coordinates.
3. Call the shared timezone service.
4. Save the returned IANA timezone.
5. Commit changes.
6. Log successes/failures.
7. Avoid modifying trips that already have a timezone.
8. Support rerunning safely.

Conceptually:

```python
for itinerary in itineraries_without_timezone:
    timezone = get_timezone_for_coordinates(
        latitude=itinerary.latitude,
        longitude=itinerary.longitude,
        timestamp=...
    )

    itinerary.timezone = timezone

db.session.commit()
```

Do not duplicate the Google API logic in the script.

---

# Phase 7 — Database Datetime Migration

Identify every TripTrack datetime field that currently contains timezone-naive values.

Examples may include:

```text
Event.start_time
Event.end_time
Accommodation.check_in
Accommodation.check_out
Flight.departure_time
Flight.arrival_time
```

Only migrate fields that represent an actual point in time.

## Existing data conversion

Existing naive datetimes currently represent the user's trip-local time.

For each existing record:

```text
naive datetime
+
trip.timezone
↓
timezone-aware local datetime
↓
UTC
```

Example:

```text
Existing:
2026-09-10 23:00
Trip timezone:
Asia/Tokyo

Convert:
2026-09-10 23:00 Asia/Tokyo
↓
2026-09-10 14:00 UTC
```

Use Python's standard-library `zoneinfo`:

```python
from zoneinfo import ZoneInfo
```

Do not use fixed offsets.

---

# Phase 8 — Change Database Columns

Change relevant SQLAlchemy columns to:

```python
db.DateTime(timezone=True)
```

PostgreSQL should use:

```text
TIMESTAMP WITH TIME ZONE
```

Create an Alembic migration.

The migration must:

1. Add `timezone`.
2. Backfill trip timezones.
3. Convert existing naive datetimes using the trip timezone.
4. Change datetime columns to timezone-aware.
5. Make `timezone` non-nullable once all trips have been populated.

Be careful with migration ordering. Do not make `timezone` non-nullable before all existing trips have been populated.

---

# Phase 9 — Backend API Contract

The backend should have a simple rule:

> All datetime values received by the API must be timezone-aware UTC ISO-8601 strings.

Valid:

```text
2026-09-10T14:00:00Z
```

Also acceptable if normalised:

```text
2026-09-10T14:00:00+00:00
```

Invalid:

```text
2026-09-10T23:00:00
```

The backend should not guess what timezone a naive datetime represents.

Update Marshmallow validation/deserialisation to enforce this.

The backend should:

* Validate datetime is timezone-aware.
* Validate/normalise it to UTC.
* Store it directly.
* Return UTC.

Do not convert event datetimes to the trip timezone inside the backend API.

---

# Phase 10 — Frontend Date/Time Architecture

The frontend has two concepts:

### API representation

Always UTC:

```text
2026-09-10T14:00:00Z
```

### UI representation

Trip-local:

```text
2026-09-10 23:00
```

The trip's timezone determines how the UI interprets the event.

Extend:

```text
src/utils/dateFormattors.ts
```

rather than creating a competing date utility.

If the project does not already have a timezone-capable date library, evaluate whether the existing date library can handle IANA timezone conversion.

Do not add a dependency unless necessary.

---

# Phase 11 — Redux: API → State

When events are received from the API:

```text
UTC datetime
↓
Trip timezone
↓
Redux event state
```

The Redux layer should convert event `start` and `end` times from UTC into the trip timezone.

Example:

```text
API:
2026-09-10T14:00:00Z

Trip:
Asia/Tokyo

Redux/UI representation:
2026-09-10 23:00
```

This means components/date pickers can continue working with trip-local times.

Ensure both:

```text
start_time
end_time
```

are converted consistently.

---

# Phase 12 — Redux: Create/Edit

When creating or editing an event:

```text
Redux state/form:
23:00 Tokyo
       ↓
Trip timezone:
Asia/Tokyo
       ↓
Convert to UTC
       ↓
API payload:
14:00Z
```

The Redux create/edit function is responsible for this conversion.

The backend receives only UTC.

Example conceptual implementation:

```typescript
const startTimeUtc = convertToUtc(
    event.startTime,
    trip.timezone
);

const endTimeUtc = convertToUtc(
    event.endTime,
    trip.timezone
);
```

Then send:

```json
{
  "start_time": "2026-09-10T14:00:00Z",
  "end_time": "2026-09-10T15:00:00Z"
}
```

Do not modify the underlying UI/form behaviour unnecessarily.

---

# Phase 13 — Frontend Event Editing

Pay particular attention to editing existing events.

When an event is fetched:

```text
DB/API:
14:00 UTC
↓
Redux:
23:00 Tokyo
↓
Date picker:
23:00
```

When the user saves without changing anything:

```text
23:00 Tokyo
↓
14:00 UTC
```

It must **not** become:

```text
23:00 UTC
```

or shift by nine hours.

Add a specific regression test for this.

---

# Phase 14 — Event API Responses

The backend should return UTC:

```json
{
  "start_time": "2026-09-10T14:00:00Z",
  "end_time": "2026-09-10T15:00:00Z"
}
```

The Trip response should include:

```json
{
  "timezone": "Asia/Tokyo"
}
```

The frontend uses the trip timezone when converting event dates.

Do not return timezone-naive strings.

---

# Phase 15 — Notifications

After the datetime migration is complete:

* Notification scheduling must use the stored UTC datetime.
* Cloud Tasks should receive UTC timestamps.
* Celery should operate in UTC.
* Do not perform an additional trip-timezone conversion in the notification worker.

Example:

```text
User chooses:
23:00 Tokyo

Frontend:
→ 14:00 UTC

Database:
→ 14:00 UTC

Cloud Task:
→ 14:00 UTC

Notification:
→ fires at 23:00 Tokyo
```

This removes dependence on the Cloud Run container/server timezone.

---

# Phase 16 — Tests

## Backend

Add tests for:

* Trip creation determines timezone.
* Google Time Zone API success.
* Google Time Zone API failure.
* Invalid coordinates.
* Existing trip backfill.
* Backfill is safe to rerun.
* API rejects naive datetimes.
* API accepts UTC datetime.
* UTC values are persisted correctly.
* API returns UTC.
* Existing event migration correctly converts local time to UTC.

## Frontend

Add tests for:

* UTC → trip timezone conversion.
* Trip timezone → UTC conversion.
* Tokyo example.
* London example.
* New York example.
* DST dates.
* Event start conversion.
* Event end conversion.
* Create event sends UTC.
* Edit event sends UTC.
* Fetch → edit → save without modification does not change the time.

## Critical regression test

Test:

```text
Trip timezone: Asia/Tokyo

User enters:
2026-09-10 23:00

Create:
→ API receives 2026-09-10T14:00:00Z

Fetch:
→ Redux displays 2026-09-10 23:00

Edit without changes:
→ API still receives 2026-09-10T14:00:00Z
```

---

# Phase 17 — Migration/Deployment Order

Execute in this order:

1. Add timezone column as nullable.
2. Deploy backend timezone lookup service.
3. Deploy trip creation timezone lookup.
4. Run the existing-trip timezone backfill.
5. Run the datetime data migration.
6. Change datetime columns to timezone-aware.
7. Make trip timezone non-nullable.
8. Deploy backend UTC-only API validation.
9. Deploy frontend Redux timezone conversion.
10. Deploy notification scheduling changes.
11. Run the full test suite.
12. Manually verify several trips in different timezones.

---

# Important Constraints

Follow the existing `AGENTS.md` rules:

* Use Alembic for schema changes.
* Validate all request payloads with Marshmallow.
* Use `api_response(...)` for backend responses.
* Use existing custom exceptions.
* Perform authorisation before modifying trips.
* Keep protected routes using `@login_required` and `user_id: int`.
* Use strict TypeScript.
* Reuse `src/utils/dateFormattors.ts`.
* Keep RTK Query cache tags working.
* Do not introduce unnecessary dependencies.
* Prefer existing project patterns and abstractions.
* Keep the implementation minimal.

# Final desired behaviour

For a Tokyo trip:

```text
Trip timezone:
Asia/Tokyo

User enters:
10 September 2026, 23:00

Redux:
23:00 Asia/Tokyo

Redux create/edit:
→ 14:00 UTC

Backend:
accepts 14:00 UTC

Database:
14:00 UTC

API response:
14:00 UTC

Redux:
→ 23:00 Asia/Tokyo

UI:
23:00
```

For notifications:

```text
Database:
14:00 UTC

Cloud Task:
14:00 UTC

User:
receives notification at 23:00 Tokyo
```

The fundamental rule is:

**Frontend owns timezone conversion. Backend/database own UTC. Trip owns the timezone definition.**
