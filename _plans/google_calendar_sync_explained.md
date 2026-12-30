# Google Calendar two-way sync: a teaching guide

> Written from the code on branch `feat/google-calendar-sync` (PR 41). Nothing here was run against real Google;
> the only automated checks use a fake Google client (`tests/fakes.py::FakeCalendarClient`). Where I am inferring
> behaviour of Google's API rather than reading it in this repo, I say so. This file is in `_plans/`, which is git-ignored.

**Conventions used throughout**

- Backend paths are relative to `event-planner-app-backend/src/` (so `calendar_sync/pull.py` means
  `event-planner-app-backend/src/calendar_sync/pull.py`). Frontend paths are relative to `event-planner-app-frontend/src/`.
- "App" = your trip planner. "Google" = Google Calendar. A **trip calendar** = one Google calendar named
  `TripTrack: <trip name>` that belongs to one user for one trip.
- "Implemented" = what the code does today. "Normally recommended" = what you would usually add; I mark those explicitly.

---

## 0. The 30-second picture

```
  YOU EDIT IN THE APP                                        YOU EDIT IN GOOGLE CALENDAR
        |                                                                |
        v                                                                v
  normal route (event_routes...)                              Google sends a tiny "something changed"
  db.session.commit()                                          HTTP POST (no event data) to our webhook
        |                                                                |
  change_tracker (after_commit) --> queue_push                  webhook.py --> dispatch_job(PullCalendarJob)
        |                                                                |
        v                         ... background (Cloud Tasks) ...       v
  PushChangesJob  --> push.py --> Google Calendar API      PullCalendarJob --> pull.py <-- Google Calendar API
        |        (insert / patch / delete event)                         |   (list events since sync_token)
        v                                                                v
  calendar_links row records:                                 trip row (Event/Flight) updated/created/deleted
  "app row 42 == Google event abc, etag E,                    and the SAME calendar_links row is updated so the
   in sync as of updated_at T"                                 echo of our own change is recognised and ignored
```

Everything hangs on one table, `calendar_links`, which says "this app row and that Google event are the same thing, and
this is the version we last agreed on". Both directions read and write it.

---

## 1. Diagrams

Diagrams are Mermaid (renders in GitHub, VS Code with the Mermaid extension, Obsidian, and most markdown previewers).
In flowcharts a **solid arrow = synchronous** (the caller waits) and a **dashed arrow = asynchronous** (queued or
delivered later by another process).

### 1.1 Overall architecture

```mermaid
flowchart TB
  subgraph FE["Frontend (React)  features/googleCalendar"]
    SET["components/GoogleCalendarSettings.tsx<br/>(Settings page card)"]
    MENU["components/TripSyncMenuItem.tsx<br/>(trip menu in TripSummary.tsx)"]
    SLICE["services/googleCalendarApiSlice.ts<br/>RTK Query, cache tag 'CalendarSync'"]
  end

  subgraph BE["Flask backend on Cloud Run"]
    direction TB
    subgraph HTTP["HTTP entry points"]
      CR["routes/calendar_routes.py<br/>calendar_bp at /api/calendar<br/>status, connect, callback, connection,<br/>trips/id, webhook"]
      IR["routes/internal_calendar_routes.py<br/>/api/internal/calendar-sync<br/>jobs/job_type, scheduled<br/>(@cloud_tasks_only)"]
    end

    subgraph EXIST["Existing app code that already ran before this feature"]
      ER["event / flight routes<br/>db.session.commit()"]
      CT["realtime/change_tracker.py<br/>collect_changes -> emit_changes<br/>(extended: EntityChange + listeners)"]
    end

    subgraph SYNC["calendar_sync/ (new)"]
      CHL["change_listener.py<br/>queue_push"]
      WH["webhook.py<br/>handle_notification"]
      JOBS["jobs/<br/>dispatch_job, registry, dispatchers<br/>PushChangesJob PullCalendarJob<br/>BootstrapCalendarJob ReconcileCalendarJob"]
      PUSH["push.py<br/>push_changes, push_trip"]
      PULL["pull.py<br/>pull_trip_calendar"]
      BOOT["bootstrap.py / reconcile.py"]
      SCHED["scheduled.py<br/>run_scheduled_sync"]
      MAP["mappers/<br/>EventMapper, FlightMapper<br/>(row to and from Google event JSON)"]
      LINK["links.py, members.py, watch.py,<br/>trip_sync.py, disconnect.py, failures.py"]
      CLI["client.py<br/>CalendarClient protocol<br/>GoogleCalendarClient"]
      AUTH["oauth.py, connections.py, crypto.py,<br/>settings.py"]
    end

    DB[("MySQL<br/>calendar_connections<br/>trip_calendars<br/>calendar_links<br/>+ existing events, flights,<br/>itinerary_users")]
  end

  subgraph EXT["External services"]
    GOA["Google OAuth<br/>accounts.google.com<br/>oauth2.googleapis.com"]
    GCAL["Google Calendar API v3<br/>(events, calendars, watch)"]
    GTASKS["Cloud Tasks queue<br/>(same queue as ai_tasks)"]
    GSCHED["Cloud Scheduler<br/>daily POST"]
  end

  SET --> SLICE
  MENU --> SLICE
  SLICE -->|"HTTPS /api/calendar/google/*"| CR

  CR -->|"build_authorization_url / exchange_code"| AUTH
  AUTH --> GOA
  CR -->|"PUT trips/id: enable_trip_sync<br/>creates the Google calendar"| LINK
  LINK --> CLI
  CLI --> GCAL
  CR -.->|"dispatch_job(BootstrapCalendarJob)"| JOBS

  ER --> DB
  ER --> CT
  CT -->|"after_commit: notify_listeners"| CHL
  CHL -.->|"dispatch_job(PushChangesJob)"| JOBS

  GCAL -.->|"webhook POST (headers only)"| CR
  CR --> WH
  WH -.->|"dispatch_job(PullCalendarJob)"| JOBS

  GSCHED -.->|"daily POST /scheduled"| IR
  IR --> SCHED
  SCHED -.->|"ReconcileCalendarJob per trip calendar"| JOBS

  JOBS -.->|"create_task (CloudTasksJobDispatcher)"| GTASKS
  GTASKS -.->|"POST /jobs/job_type with OIDC token"| IR
  IR -->|"run_job(job)"| PUSH
  IR --> PULL
  IR --> BOOT

  PUSH --> MAP
  PULL --> MAP
  PUSH --> CLI
  PULL --> CLI
  BOOT --> PUSH
  BOOT --> PULL
  PUSH --> DB
  PULL --> DB
  LINK --> DB
  AUTH --> DB
```

How to read it: the left-to-right journey of an app edit is `ER -> CT -> CHL -> JOBS -> GTASKS -> IR -> PUSH -> CLI -> GCAL`.
The journey of a Google edit is `GCAL -> CR(webhook) -> WH -> JOBS -> GTASKS -> IR -> PULL -> DB`. Notice that **neither
direction does its real work inside the HTTP request that triggered it**; both just enqueue a job and return.

### 1.2 Outbound sync: app change to Google

```mermaid
sequenceDiagram
  autonumber
  participant U as User browser
  participant R as event_routes (existing)
  participant DB as MySQL
  participant CT as change_tracker.py
  participant CL as change_listener.py
  participant D as jobs/dispatchers.py
  participant Q as Cloud Tasks
  participant IR as internal_calendar_routes.py
  participant P as push.py
  participant M as mappers (EventMapper)
  participant G as Google Calendar API

  U->>R: PATCH /itineraries/id/events/id
  R->>DB: UPDATE events (updated_at = now UTC)
  Note over CT: after_flush: collect_changes<br/>stores EntityChange(itinerary_id, "event", id, deleted=False)
  R->>DB: COMMIT
  Note over CT: after_commit: emit_changes<br/>1) socket.io "trip changed" (existing)<br/>2) notify_listeners -> queue_push
  CT->>CL: queue_push([EntityChange])
  CL->>D: dispatch_job(PushChangesJob(changes))
  D->>Q: create_task(POST .../jobs/push-changes, JSON ids only)
  R-->>U: 200 (browser is done here)
  Q--)IR: POST /api/internal/calendar-sync/jobs/push-changes (OIDC token)
  Note over IR: ASYNC from here on
  IR->>IR: @cloud_tasks_only verifies token<br/>get_job_class("push-changes").from_payload()
  IR->>P: run_job -> push_changes(changes, google_client_for_user)
  P->>DB: trip_calendars_for_members(itinerary_id)<br/>(every member who enabled sync)
  loop each member's TripCalendar (isolate_user_failure)
    P->>DB: mapper.load(entity_id), find_link(...)
    alt link exists and synced_updated_at >= obj.updated_at
      P-->>P: skip, already in sync
    else needs push
      P->>M: to_google(obj)
      alt no link
        P->>G: events.insert
      else link exists
        P->>G: events.patch(link.google_event_id)
      end
      G-->>P: event with id + etag
      P->>DB: record_sync: calendar_links.etag, synced_updated_at = obj.updated_at
    end
    P->>DB: COMMIT
  end
  IR-->>Q: 200 (task done)
```

### 1.3 Inbound sync: Google change to app

```mermaid
sequenceDiagram
  autonumber
  participant GU as User in Google Calendar
  participant G as Google
  participant W as webhook_route + webhook.py
  participant D as jobs/dispatchers.py
  participant Q as Cloud Tasks
  participant IR as internal_calendar_routes.py
  participant PL as pull.py
  participant C as client.py (GoogleCalendarClient)
  participant DB as MySQL
  participant CT as change_tracker.py

  GU->>G: edit / delete / create an event
  G--)W: POST /api/calendar/google/webhook<br/>headers X-Goog-Channel-ID, -Token, -Resource-State (no body)
  W->>DB: find trip_calendars by channel_id,<br/>secrets.compare_digest(channel_token)
  W->>D: dispatch_job(PullCalendarJob(trip_calendar.id))<br/>(skipped if state == "sync")
  D->>Q: create_task(.../jobs/pull-calendar)
  W-->>G: 200 immediately
  Q--)IR: POST /jobs/pull-calendar (OIDC)
  Note over IR: ASYNC from here on
  IR->>PL: pull_trip_calendar(trip_calendar_id, client_for)
  PL->>DB: SELECT trip_calendars ... FOR UPDATE (row lock)
  PL->>DB: member_role(): admin / editor / viewer / None?
  PL->>C: list_events(google_calendar_id, trip_calendar.sync_token)
  C->>G: events.list(syncToken=..., singleEvents=true)
  G-->>C: only events changed since that token + nextSyncToken
  loop each Google event (own SAVEPOINT)
    alt role is viewer
      PL-->>PL: nothing applied (one-way)
    else status == "cancelled"
      PL->>DB: delete calendar_links row, then delete the Event (never a Flight)
    else no link found for google_event_id
      PL->>DB: create Event + link (_create_from_google)
    else link found
      PL-->>PL: etag == link.etag ? ignore (our own echo)
      PL-->>PL: Google "updated" <= row.updated_at ? ignore (app is newer)
      PL->>DB: otherwise apply_google(), record_sync()
    end
  end
  PL->>DB: trip_calendar.sync_token = nextSyncToken, then COMMIT
  Note over CT: after_commit fires for the rows pull changed ->
  CT--)D: queue_push -> PushChangesJob (propagates to OTHER members,<br/>a no-op for this user because the link is already in sync)
```

### 1.4 How the two directions meet, and the guards that stop loops, duplicates and conflicts

The two directions share three things: the `calendar_links` row, the `etag` Google stamps on every event version, and the
app row's `updated_at`. Each hazard has a specific guard:

```mermaid
flowchart LR
  subgraph APP["App row (events / flights)"]
    UA["updated_at<br/>(set in Python at every flush:<br/>AuditMixin default+onupdate)"]
  end
  subgraph LNK["calendar_links row (per trip calendar)"]
    SU["synced_updated_at<br/>= row.updated_at when last agreed"]
    ET["etag<br/>= Google's version stamp when last agreed"]
    GID["google_event_id + (entity, entity_id)<br/>both UNIQUE per trip_calendar"]
  end
  subgraph GOO["Google event"]
    GE["etag (changes on every edit)"]
    GUP["updated (Google's timestamp)"]
  end

  UA -- "push.py _is_in_sync:<br/>synced_updated_at >= updated_at ?<br/>then skip the API call" --> SU
  GE -- "pull.py _update_from_google:<br/>link.etag == event.etag ?<br/>then it is our own echo, ignore" --> ET
  GUP -- "pull.py _update_from_google:<br/>Google updated <= row.updated_at ?<br/>then the app edit is newer, ignore" --> UA
```

| Hazard | What stops it | Where (file / function) |
|---|---|---|
| **App pushes to Google, Google tells us, we apply it back, we push again...** (echo loop, direction 1) | `record_sync` stores the etag Google returned for our own write. When the notification for that write arrives, `link.etag == google_event["etag"]` so the pull ignores it. | `calendar_sync/links.py::record_sync`, `pull.py::_update_from_google` (the first `if`) |
| **Pull applies a Google edit to the app row, row commit triggers a push back to Google** (echo loop, direction 2) | After applying, pull calls `record_sync`, which sets `synced_updated_at = obj.updated_at` (the value the flush just wrote). The push that the commit triggers sees `synced_updated_at >= updated_at` and does nothing for this user. | `pull.py::_update_from_google` then `push.py::_is_in_sync` |
| **Push deletes a Google event, Google reports it "cancelled", pull deletes the app row again** | `delete_remote` deletes the `calendar_links` row. When the "cancelled" event comes back, `_delete_from_google` finds no link and returns. | `push.py::delete_remote`, `pull.py::_delete_from_google` |
| **Pull deletes an app row, commit triggers a push-delete, which deletes the Google event a second time** | `_delete_from_google` removes the link *before* deleting the row ("Dropping the link first stops the follow-up push from deleting it again" in the code comment). The follow-up push-delete finds no link for this user and is a no-op. | `pull.py::_delete_from_google`, `push.py::delete_remote` |
| **Duplicate Google events for the same app row** | Unique constraint `(trip_calendar_id, entity, entity_id)` on `calendar_links`; every push looks up the link first and patches instead of inserting. *Does not fully protect against races: see section 5.* | `models/calendar_model.py::CalendarLink`, `push.py::upsert_remote` |
| **Duplicate app rows for the same Google event** | Unique constraint `(trip_calendar_id, google_event_id)`; `apply_google_event` looks the link up by `google_event_id` first and only creates a row when none is found. | `pull.py::apply_google_event` |
| **Two edits to the same thing, one in each place** | "Later edit wins", decided by comparing Google's `updated` to the row's `updated_at` (pull side) and `synced_updated_at` vs `updated_at` (push side). Whole-record, not per field. | `pull.py::_update_from_google`, `push.py::_is_in_sync` |
| **Two pulls of one calendar running at once** (e.g. two webhooks close together) | `SELECT ... FOR UPDATE` on the `trip_calendars` row; the second pull waits, then finds nothing new. | `pull.py::_lock_trip_calendar` |
| **One bad Google event breaking the whole batch** | Each event is applied in its own SAVEPOINT (`db.session.begin_nested()`); failure is logged and skipped. | `pull.py::_apply_all` |
| **One user's Google problem blocking everyone else's sync** | Every per-user step runs inside `isolate_user_failure(user_id)`, which rolls back, logs and swallows the error. | `failures.py`, used in `push.py`, `pull.py`, `watch.py`, `bootstrap.py`, `reconcile.py` |
| **Viewers changing the trip through Google** | `pull_trip_calendar` only calls `_apply_all` when the member's role is admin or editor (`EDIT_ROLES`); viewers still get pushes. | `pull.py::EDIT_ROLES`, `members.py::member_role` |
| **Forged webhook calls** | Channel id must exist and the channel token (random, stored in `trip_calendars.channel_token`) must match; compared with `secrets.compare_digest`. | `webhook.py::_find_trip_calendar` |
| **Anyone calling the internal job routes** | `@cloud_tasks_only` checks a Google-signed OIDC token whose email must equal `CLOUD_TASKS_SERVICE_ACCOUNT`. | `middleware/cloud_tasks_auth.py` (existing), used in `internal_calendar_routes.py` |

### 1.5 Synchronous vs asynchronous: what runs where

| Trigger | Synchronous part (inside the HTTP request) | Asynchronous part (queued, runs later in another request) |
|---|---|---|
| User connects Google | `POST /google/connect` returns a Google URL; browser leaves the app; Google redirects to `GET /google/callback`, which exchanges the code with Google (one blocking HTTP call) and stores the encrypted token | none |
| User enables sync on a trip | `PUT /google/trips/<id>`: `enable_trip_sync` calls Google to create the calendar (blocking), inserts `trip_calendars`, enqueues `BootstrapCalendarJob` | `BootstrapCalendarJob` -> `bootstrap_trip_calendar`: push everything, pull once, start watch channel |
| User edits/creates/deletes event or flight | the normal route and its commit; then `queue_push` makes one blocking `create_task` call to Cloud Tasks | `PushChangesJob` -> `push_changes` |
| Google notifies us | `POST /google/webhook` verifies channel+token, makes one `create_task` call, returns 200 | `PullCalendarJob` -> `pull_trip_calendar` |
| Daily safety net | `POST /internal/calendar-sync/scheduled` (from Cloud Scheduler): renews channels (blocking Google calls, one per expiring calendar), enqueues one `ReconcileCalendarJob` per trip calendar | `ReconcileCalendarJob` -> `reconcile_trip_calendar`: pull, then `push_trip` |
| User disconnects | `DELETE /google/connection`: stops channels, revokes token, deletes rows, all inside the request | none |
| User disables one trip | `DELETE /google/trips/<id>`: stops channel, deletes `trip_calendars` row (links cascade) | none |

Which job executor is used is decided by `jobs/dispatchers.py::get_job_dispatcher`: env var `CALENDAR_JOB_DISPATCHER`
if set; otherwise `inline` when `TESTING`, `cloud_tasks` when `ENVIRONMENT=PROD`, else `thread` (see
`ai_tasks/dispatchers/factory.py::default_dispatcher_name`). With `thread` or `inline` the "async" part still has the same
code path; only the transport differs.

### 1.6 Data model

```mermaid
erDiagram
  users ||--o| calendar_connections : "has one (PK = user_id)"
  users ||--o{ trip_calendars : owns
  itineraries ||--o{ trip_calendars : "synced by"
  trip_calendars ||--o{ calendar_links : contains
  itineraries ||--o{ events : has
  itineraries ||--o{ flights : has
  itineraries ||--o{ itinerary_users : "members and roles"

  calendar_connections {
    int user_id PK
    text encrypted_refresh_token "Fernet ciphertext"
  }
  trip_calendars {
    int id PK
    int user_id FK
    int itinerary_id FK
    string google_calendar_id "the TripTrack calendar"
    text sync_token "Google incremental-sync cursor"
    string channel_id UK "our watch channel id"
    string channel_token "secret Google echoes back"
    string channel_resource_id "needed to stop the channel"
    datetime channel_expires_at "UTC, naive"
  }
  calendar_links {
    int id PK
    int trip_calendar_id FK
    string entity "event or flight"
    int entity_id "id in events or flights"
    string google_event_id
    string etag "Google version we last saw/wrote"
    datetime synced_updated_at "app updated_at we last agreed on"
  }
```

`calendar_links.entity_id` is a plain integer, **not** a foreign key (it can point at `events` or `flights`), so the
database does not clean it up when an event is deleted: the code does (`push.py::delete_remote`,
`push.py::_delete_orphaned_remotes`). Unique constraints: `trip_calendars (user_id, itinerary_id)`;
`calendar_links (trip_calendar_id, entity, entity_id)` and `(trip_calendar_id, google_event_id)`.

---

## 2. File-by-file breakdown

### 2A. New files

Reading order that works best: models -> `client.py` -> `mappers/` -> `push.py` -> `pull.py` -> `jobs/` -> routes. Each entry:
**Purpose / Key logic / Relationships / Data flow / Why here.**

#### Database

**`models/calendar_model.py`** (three models: `CalendarConnection`, `TripCalendar`, `CalendarLink`)
- *Purpose:* the only persistent state of the integration.
- *Key logic:* `CalendarConnection` is one row per user (primary key `user_id`) holding `encrypted_refresh_token`.
  `TripCalendar` is one row per (user, trip) holding the Google calendar id, the `sync_token`, and the four `channel_*` columns
  describing the webhook subscription. `CalendarLink` is one row per (trip calendar, entity, entity id) holding the Google event id,
  `etag` and `synced_updated_at`. `TripCalendar.links` uses `cascade="all, delete-orphan"`, so deleting a trip calendar through the ORM deletes its links.
- *Relationships:* imported by almost every `calendar_sync` module via `from ..models import ...`; exported from `models/__init__.py`; registered in `register_models()` in `src/__init__.py`.
- *Data flow:* written by `connections.py`, `trip_sync.py`, `watch.py`, `links.py`, `pull.py`; read everywhere.
- *Why here:* the three tables separate three lifetimes: the account (connection), the per-trip subscription (trip calendar), the per-row mapping (link).
  `calendar_links.entity_id` is deliberately not a foreign key because it points at either `events` or `flights`.

**`migrations/versions/7f3a9c1d5b2e_added_calendar_sync_tables.py`**
- *Purpose:* Alembic migration creating the three tables, indexes and unique constraints. `down_revision = "c3d4e5f6a7b8"` (the trip-templates migration).
- *Key logic:* FKs use `ondelete="CASCADE"` to `users`/`itineraries`/`trip_calendars`. `downgrade()` drops the three tables in dependency order.
- *Note:* it was only rendered to SQL offline; it has not been run against a real database.

#### Core plumbing (`calendar_sync/`)

**`settings.py`** — `CalendarSyncSettings` (frozen dataclass) + `get_settings()`.
- Reads `GOOGLE_CALENDAR_CLIENT_ID`, `..._CLIENT_SECRET`, `..._REDIRECT_URI`, `..._WEBHOOK_URL`, `CALENDAR_TOKEN_ENCRYPTION_KEY` (all required, otherwise `CalendarNotConfiguredError`, HTTP 503) and `FRONTEND_URL` (defaults to `http://localhost:5173`).
- `get_settings()` rebuilds the object **on every call** so a missing variable only breaks calendar requests, not app start-up.
- Used by `oauth.py`, `client.py`, `crypto.py`, `watch.py`, `calendar_routes.py`. Also defines `CALENDAR_SCOPE` (the one OAuth scope requested: full Calendar access).

**`crypto.py`** — `TokenCipher` wraps `cryptography.fernet.Fernet` (symmetric authenticated encryption); `get_token_cipher()` builds it from the settings key.
- Used only by `connections.py` to encrypt before writing and decrypt before using the refresh token. Lose the key and every stored token becomes unreadable (users must reconnect).

**`client.py`** — the only file that talks to the Google Calendar API.
- `CalendarClient` is a `Protocol` (an interface): `create_calendar`, `insert_event`, `update_event` (uses Google `patch`), `delete_event`, `list_events`, `watch_events`, `stop_channel`. `GoogleCalendarClient` implements it with `googleapiclient`.
- `_execute()` translates library errors into our own: `RefreshError` -> `GoogleAuthRevokedError`; HTTP 404/410 -> `GoogleEventGoneError`; anything else -> `GoogleCalendarApiError` (HTTP 502 via `exceptions.py`).
- `list_events` loops over pages (`nextPageToken`) with `singleEvents=True` and returns `EventsPage(events, next_sync_token)`; a 404/410 while using a sync token is turned into `SyncTokenExpiredError`.
- `build_credentials(refresh_token)` makes a `Credentials(token=None, refresh_token=...)`: there is no stored access token, google-auth fetches one on first use (see concept 4.1).
- `ClientFactory = Callable[[int], CalendarClient]` (user id -> client) is the type passed around so tests can pass a fake.
- *Why here / design:* every other module depends on the Protocol, never on Google's library. That is what lets `tests/fakes.py::FakeCalendarClient` replace Google in all tests.

**`oauth.py`** — three plain functions for the OAuth handshake.
- `build_authorization_url(state)` builds the `accounts.google.com` URL with `access_type=offline` and `prompt=consent` (so Google always returns a refresh token). `exchange_code_for_refresh_token(code)` POSTs the one-time code to Google's token endpoint with `requests` (10 s timeout) and returns only the refresh token. `revoke_token(token)` is best-effort (`suppress(RequestException)`).
- Called from `calendar_routes.py` (connect/callback) and `disconnect.py`.

**`connections.py`** — everything about "is this user connected, and give me a client for them".
- `save_refresh_token` (encrypts, upserts `CalendarConnection`, commits), `read_refresh_token` (raises `BadRequestError("Connect Google Calendar first.")` if none), `google_client_for_user(user_id)` (decrypt -> `build_credentials` -> `GoogleCalendarClient`), `synced_trip_ids`, `forget_user` (deletes all the user's `TripCalendar` rows and their `CalendarConnection`, commits).
- `google_client_for_user` is the real `ClientFactory` used by routes and by `jobs/dispatchers.py::run_job`.

**`members.py`** — two membership queries against the existing `itinerary_users` table.
- `member_role(trip_calendar)` returns the calendar owner's current role or `None` if they have left. `trip_calendars_for_members(itinerary_id)` returns trip calendars whose owner is still a member.
- *Why:* the calendar stays in the database after someone leaves a trip, so every push and pull re-checks current membership instead of trusting stale rows.

**`links.py`** — the mapping table helpers.
- `find_link(trip_calendar, entity, entity_id)` (app -> Google), `find_link_by_google_event(trip_calendar, google_event_id)` (Google -> app), `record_sync(trip_calendar, entity, obj, google_event)` (create/update the link: `google_event_id`, `etag`, `synced_updated_at = obj.updated_at`, then `flush`).
- `record_sync` is the single place that says "these two are now in agreement"; both `push.py` and `pull.py` call it after every successful write in either direction. Keeping it in one function is what keeps both directions consistent.

**`failures.py`** — failure isolation.
- `isolate_user_failure(user_id)` is a context manager: on any exception it does `db.session.rollback()` and calls `handle_user_failure`, which `forget_user()`s on `GoogleAuthRevokedError` (the user revoked access) and otherwise just logs. The exception does **not** propagate.
- Used wherever one user's problem must not stop others (see 1.4). Important side effect: errors inside it never make the HTTP job route fail, so Cloud Tasks never sees a failure to retry (section 3, scenario 4).

#### Translating rows to events (`calendar_sync/mappers/`)

**`mappers/base.py`** — `EntitySyncMapper` abstract class.
- Class attributes `entity` (e.g. `"event"`), `model`, `creatable_from_google`, `deletable_from_google` (both default `False`). Methods `load`, `list_for_trip`, `delete`, abstract `to_google(obj)` and `apply_google(obj, google_event, itinerary)`, and `create_from_google` (raises unless overridden).
- *Design:* open/closed. `push.py` and `pull.py` never mention "event" or "flight"; they ask the mapper. Adding accommodations later = write a mapper and register it.

**`mappers/event_mapper.py`** — `EventMapper`: `entity="event"`, `creatable_from_google=True`, `deletable_from_google=True`.
- `to_google` -> `summary/location/description/start/end`. `apply_google` copies back name (fallback to existing), address (fallback), description, and times (only if `end > start`), clipping to column limits (255/255/256). `create_from_google` builds a new `Event` using the trip's destination/latitude/longitude, `category="general"`, 1-hour default length if Google sent no usable end.

**`mappers/flight_mapper.py`** — `FlightMapper`: `entity="flight"`, both flags stay `False`.
- `to_google` -> summary like `✈ BA123 LHR → JFK`, location from the departure airport (address, else name, else code), description from class/booking link/notes, start/end using each airport's timezone. `apply_google` only applies **rescheduling** (new depart/arrive times), because the flight's other data is owned by the app.

**`mappers/registry.py`** — module-level dict `_MAPPERS`; `register_mapper`, `has_mapper`, `get_mapper`, `all_mappers`, `creation_mapper` (the first mapper with `creatable_from_google`). **`mappers/__init__.py`** registers `EventMapper()` and `FlightMapper()` on import (so importing the package is what turns the feature on for those two entities).

**`mappers/times.py`** — time conversions. `ensure_utc` treats naive datetimes (as MySQL returns them) as UTC; `to_google_time`, `from_google_time` (handles both timed `dateTime` and all-day `date` nodes, using the node's `timeZone`, else the trip's, else UTC), `parse_google_timestamp` (for Google's `updated`).

#### The two sync directions

**`push.py`** — app -> Google.
- `upsert_remote(trip_calendar, client, mapper, obj)`: find link; if `_is_in_sync` return; else `insert_event` (no link) or `update_event` (link); if Google answers "gone" for the update, insert instead; then `record_sync`.
- `delete_remote`: delete the Google event (ignoring "already gone") and the link.
- `push_change(trip_calendar, client, change)`: load the row; missing or `change.deleted` -> `delete_remote`, otherwise `upsert_remote`.
- `push_trip(trip_calendar, client)`: upsert **every** row of every mapper for the trip, then `_delete_orphaned_remotes` (links whose app row no longer exists). This is the "catch up from scratch" function.
- `push_changes(changes, client_for)`: the entry point for `PushChangesJob`. Groups changes by trip, finds `trip_calendars_for_members`, and for each member inside `isolate_user_failure` pushes all that trip's changes and commits **once per member**.
- *Called by:* `jobs/calendar_jobs.py` (`PushChangesJob`), `bootstrap.py`, `reconcile.py`. *Calls:* `mappers`, `links`, `members`, `client`.
- *Design:* it receives ids and reloads rows at run time, so it always pushes the latest state, not the state at the moment of the original edit.

**`pull.py`** — Google -> app. Read this carefully: it holds the conflict/loop logic.
- `pull_trip_calendar(trip_calendar_id, client_for)`: `_lock_trip_calendar` (`FOR UPDATE`), check `member_role` (none -> commit and return), then inside `isolate_user_failure`: `_list_events` (full list if the stored `sync_token` is rejected), `_apply_all` only if role is admin/editor, store `next_sync_token`, commit.
- `apply_google_event`: `status == "cancelled"` -> `_delete_from_google`; no link -> `_create_from_google`; link -> `_update_from_google`.
- `_update_from_google`: (1) `link.etag == event["etag"]` -> ignore; (2) row missing -> drop link; (3) `google updated <= row.updated_at` -> ignore; (4) otherwise `mapper.apply_google`, set `updated_by_id`, flush, `record_sync`.
- `_delete_from_google`: drops the link, then deletes the row only if `mapper.deletable_from_google`.
- `_create_from_google`: `creation_mapper().create_from_google(...)`, sets `created_by_id`/`updated_by_id` to the calendar's owner (the project's `AuditMixin` rule), flush, `record_sync`.
- `_apply_all` wraps each event in `db.session.begin_nested()` (a SAVEPOINT) and logs-and-continues on error.

**`bootstrap.py`** — `bootstrap_trip_calendar`: first sync for a newly enabled trip calendar. In order: `push_trip` -> commit -> `pull_trip_calendar` -> `start_watch` -> commit. The pull in the middle is what obtains the first `sync_token` (so later pulls are incremental), and pulling *after* pushing means Google already contains our events and their etags are recognised as echoes.

**`reconcile.py`** — `reconcile_trip_calendar`: `pull_trip_calendar` then `push_trip`. Pull first so a later Google edit wins; then push whatever is still out of sync. This is the daily self-healing job.

**`scheduled.py`** — `run_scheduled_sync(client_for)` returns `ScheduledSyncResult(channels_renewed, calendars_queued)`: calls `watch.renew_expiring_channels`, then enqueues a `ReconcileCalendarJob` for **every** `TripCalendar` (fan-out so one HTTP request never does all the work).

#### Subscriptions, enabling and disconnecting

**`watch.py`** — Google "watch channels" (webhook subscriptions).
- `start_watch` stops any existing channel, generates `channel_id = uuid4().hex` and `token = secrets.token_urlsafe(32)`, calls `client.watch_events(calendar_id, channel_id, token, settings.webhook_url)` and stores channel id/token/resource id/expiry (converted to naive UTC). `stop_watch` calls `client.stop_channel` (ignoring "gone"/"revoked") and nulls the four columns.
- `trip_calendars_needing_channel` = rows with no channel or expiring within `RENEW_WINDOW` (2 days). `renew_expiring_channels` loops them with `isolate_user_failure`, committing per calendar.
- Channels live at most 7 days (`CHANNEL_TTL_SECONDS` in `client.py`); that is why the daily job exists.

**`trip_sync.py`** — `enable_trip_sync` (idempotent: returns the existing `TripCalendar`; requires a connection; creates the Google calendar named `"TripTrack: " + itinerary.name` in the trip's timezone; inserts `TripCalendar`; commits) and `disable_trip_sync` (stop watch, delete `TripCalendar`, commit; the Google calendar is intentionally left behind).

**`disconnect.py`** — `disconnect_account`: stop every channel for the user, `revoke_token`, then `forget_user`. Google calendars and events already created stay in the user's Google account.

**`webhook.py`** — `handle_notification(channel_id, token, resource_state)`: look up `TripCalendar` by `channel_id`, `compare_digest` the token (else `UserNotAuthorisedError`, HTTP 403), and `dispatch_job(PullCalendarJob)` unless the state is `"sync"` (Google's hello message right after a channel is created).

**`change_listener.py`** — `queue_push(changes)`: filters `EntityChange`s to entities that have a mapper (`has_mapper`) and enqueues one `PushChangesJob` if any remain. Registered in `src/__init__.py::initialise_calendar_sync`.

#### Background jobs (`calendar_sync/jobs/`)

**`jobs/base.py`** — `CalendarJob` ABC: class attributes `job_type` and `payload_schema`; abstract `run(client_for)`; `to_payload()` (dataclass -> JSON dict via the Marshmallow schema) and `from_payload()` (JSON -> dataclass). A job must be serialisable because Cloud Tasks runs it in a different HTTP request.

**`jobs/calendar_jobs.py`** — four frozen dataclasses, each decorated `@register_job`:

| Class | `job_type` (URL segment) | Fields | `run()` calls |
|---|---|---|---|
| `PushChangesJob` | `push-changes` | `changes: list[EntityChange]` | `push.push_changes` |
| `PullCalendarJob` | `pull-calendar` | `trip_calendar_id` | `pull.pull_trip_calendar` |
| `BootstrapCalendarJob` | `bootstrap-calendar` | `trip_calendar_id` | `bootstrap.bootstrap_trip_calendar` |
| `ReconcileCalendarJob` | `reconcile-calendar` | `trip_calendar_id` | `reconcile.reconcile_trip_calendar` |

**`jobs/registry.py`** — `register_job`, `get_job_class(job_type)` (imports `calendar_jobs` lazily so registration happens, raises `UnknownCalendarJobTypeError` -> 404 for unknown types).

**`jobs/dispatchers.py`** — how a job leaves the request: `JobDispatcher` Protocol with `dispatch(job)`; `InlineJobDispatcher` (run now, same process), `LocalThreadJobDispatcher` (daemon thread with an app context; dev only), `CloudTasksJobDispatcher` (`build_http_task(settings, url, payload=job.to_payload())` then `create_task`; URL = `{SERVICE_BASE_URL}/api/internal/calendar-sync/jobs/{job_type}`). `run_job(job)` = `job.run(google_client_for_user)`. `get_job_dispatcher()` picks one via `get_or_build_dispatcher` and caches it in `app.extensions`.

**`jobs/__init__.py`** — exposes `dispatch_job(job)` = `get_job_dispatcher().dispatch(job)`, the one function every producer (listener, webhook, routes, scheduler) calls.

#### HTTP layer and schemas

**`routes/calendar_routes.py`** — `calendar_bp` mounted at `/api/calendar` (in `register_blueprints`).

| Route | Auth | What it does |
|---|---|---|
| `GET /google/status` | `@login_required` | `{connected, synced_trip_ids}` (camel-cased by `api_response`) |
| `POST /google/connect` | login | stores a random `state` in the Flask session (`calendar_oauth_state`), returns the Google URL |
| `GET /google/callback` | login | validates `state` (`compare_digest`) and `code`; on success saves the encrypted token and redirects to `{FRONTEND_URL}/settings?calendar=connected`, on any failure redirects with `calendar=failed` |
| `DELETE /google/connection` | login | `disconnect_account` |
| `PUT /google/trips/<id>` | login + `itinerary_access_required(ALL_ROLES)` | `enable_trip_sync`, then enqueue `BootstrapCalendarJob` |
| `DELETE /google/trips/<id>` | same | `disable_trip_sync` |
| `POST /google/webhook` | **none** (token-checked in `webhook.py`) | reads the three `X-Goog-*` headers, calls `handle_notification` |

**`routes/internal_calendar_routes.py`** — `internal_calendar_bp` at `/api/internal/calendar-sync`, both routes `@cloud_tasks_only`: `POST /jobs/<job_type>` (`get_job_class(...).from_payload(request.get_json())` then `run_job`) and `POST /scheduled` (`run_scheduled_sync`, returns the two counts).

**`schemas/calendar_job_schema.py`** — Marshmallow schemas for job JSON: `EntityChangeSchema` (a `post_load` rebuilds the `EntityChange` dataclass), `PushChangesPayloadSchema`, `TripCalendarPayloadSchema`. **`schemas/calendar_schema.py`** — `OAuthCallbackSchema` (`state`, `code`; unknown query params such as `scope` are ignored via `EXCLUDE`). Both follow the project rule "validate all request payloads with Marshmallow".

#### Shared infrastructure added

**`ai_tasks/dispatchers/http_task.py`** — `build_http_task(settings, url, name=None, payload=None)`: builds the Cloud Tasks HTTP POST with an OIDC token (service account + audience) and an optional JSON body; extracted from the AI task dispatcher so both features share it (see 2B).

**`.env.example`** — documents the five new env vars.

#### Tests (all new)

| File | What it proves (using `FakeCalendarClient`, never real Google) |
|---|---|
| `tests/unit/calendar_sync/test_settings_and_crypto.py` | env validation, encrypt/decrypt round trip |
| `.../test_client.py` | error translation, paging, sync-token expiry (against a stubbed Google service object, not the network) |
| `.../test_oauth_and_connections.py` | URL building, code exchange, token storage, `forget_user` |
| `.../test_mappers.py` | row<->event conversion, all-day events, flight rescheduling only |
| `.../test_trip_sync_and_watch.py` | enabling/disabling, channel start/stop/renew |
| `.../test_push.py` | insert/patch/skip/delete, every member incl. viewers, one failing member |
| `.../test_pull.py` | later-edit-wins, own echo ignored, create/cancel, viewers one-way, token expiry, bad event, revoked access |
| `.../test_bootstrap_and_reconcile.py` | first sync order, catch-up |
| `.../test_jobs.py` | payload round-trips, dispatchers |
| `tests/functions/routes/test_calendar_routes.py` | each route per role, OAuth state replay, webhook token checks |
| `tests/functions/routes/test_internal_calendar_routes.py` | OIDC-guarded job + scheduled routes |

#### Frontend (all new, under `features/googleCalendar/`)

- **`types.ts`** — `CalendarStatus {connected, syncedTripIds}`, `AuthorisationLink {url}`, `ConnectResult`.
- **`utils.ts`** — `isTripSynced(status, tripId)`, `tripSyncLabel(synced)`, `parseConnectResult(value)` (accepts only `"connected"`/`"failed"`), and the toast messages.
- **`services/googleCalendarApiSlice.ts`** — RTK Query endpoints on the shared `apiSlice`: `getCalendarStatus` (provides tag `CalendarSync`), `connectCalendar` (POST), `disconnectCalendar`, `enableTripSync`, `disableTripSync` (each invalidates `CalendarSync`, which refetches status).
- **`hooks/useConnectCalendar.ts`** — calls the connect mutation, then `window.location.assign(data.url)` (full-page redirect to Google); error toast on failure. **`useDisconnectCalendar.ts`**, **`useToggleTripSync.ts`** — success/error toasts following the project's `useDeleteExpense` pattern. **`useConnectResultToast.ts`** — reads `?calendar=` from the URL, shows a success/error toast, then removes the param (`setSearchParams(..., {replace: true})`).
- **`components/GoogleCalendarSettings.tsx`** — uses `StateGate`; shows "Connect Google Calendar" (`btn-primary`) or "Disconnect" (`btn-secondary`). **`components/TripSyncMenuItem.tsx`** — a `DropdownMenuItem` toggling sync; disabled until connected or while a request is running. **`components/index.ts`** barrel.
- **`__tests__/`** — `utils.test.ts`, `GoogleCalendarSettings.test.tsx`, `TripSyncMenuItem.test.tsx` using `mockApi`/`renderWithProviders`. Note: the frontend tests need `VITE_API_URL` set (the main checkout has it in a git-ignored `.env`).

### 2B. Modified existing files (what changed and why)

| File | What changed | Why / how it supports the feature |
|---|---|---|
| **`realtime/change_tracker.py`** | Added frozen dataclass `EntityChange(itinerary_id, entity, entity_id, deleted)`; `ChangeListener` type; `_LISTENERS` list; `register_change_listener()`; `notify_listeners()`; a new session key `RECORDS_INFO_KEY`. `collect_changes` (runs on SQLAlchemy `after_flush`) now also stores one `EntityChange` per changed tracked row, keyed by `(itinerary_id, entity, entity_id)` so a row changed twice in one commit is reported once (the last flush wins, so a delete that follows an earlier update is what gets reported). `emit_changes` (runs on `after_commit`) calls `notify_listeners` after the socket.io emit. `discard_changes` (after rollback) also drops the records. | This file already knew exactly which trip rows changed in each commit (for live browser updates). The calendar feature reuses that instead of adding its own SQLAlchemy hooks: it registers a listener and gets "these rows changed" for free, for **every** code path that commits (routes, AI edits, pull jobs). No existing behaviour changed; listener errors are caught and logged so they can never break a commit. Records hold ids only, never ORM objects, because `after_commit` cannot run SQL. |
| **`realtime/__init__.py`** | Exports `EntityChange` and `register_change_listener`. | Public API for `calendar_sync` and the job schemas. |
| **`src/__init__.py`** | (1) New `initialise_calendar_sync(testing)` called from `initialise_extensions` right after `initialise_realtime`; it registers `queue_push` as a change listener **unless testing**. (2) `register_models()` imports `CalendarConnection`, `CalendarLink`, `TripCalendar` so Alembic/SQLAlchemy see them. (3) `register_blueprints()` mounts `calendar_bp` at `/api/calendar` and `internal_calendar_bp` at `/api/internal/calendar-sync`. | The single place where the feature is switched on. Skipping registration under `testing` keeps the existing 1,200 tests offline; the sync tests call push/pull directly with a fake client. |
| **`models/__init__.py`**, **`routes/__init__.py`** | Export the new models and blueprints (alphabetical, ruff `RUF022`). | Barrel files used by the rest of the app. |
| **`exceptions.py`** | Added `CalendarNotConfiguredError` (503), `GoogleCalendarApiError` (502), `UnknownCalendarJobTypeError` (404). | The project's rule: raise typed `AppError`s and let the handler turn them into `api_response`. |
| **`ai_tasks/dispatchers/cloud_tasks.py`** | `CloudTasksDispatcher.dispatch` now builds its task with the shared `build_http_task(...)` instead of inline `tasks_v2.Task(...)` code. Behaviour is unchanged (same name, deadline, OIDC token). | Avoids copy-pasting the OIDC/deadline task setup into the calendar dispatcher (DRY). The existing AI-task tests still pass. |
| **`ai_tasks/dispatchers/factory.py`** | `get_dispatcher()` was generalised into `get_or_build_dispatcher(extension_key, env_var, builders)` (generic over the dispatcher type); `get_dispatcher()` is now a one-liner calling it with `AI_TASK_DISPATCHER`. | Lets the calendar feature get the same "inline in tests, thread in dev, Cloud Tasks in PROD, overridable by env var" selection with its own env var (`CALENDAR_JOB_DISPATCHER`) and cache slot. |
| **`../.gitignore`** (repo root) | +1 line (allows `.env.example` to be committed). | So the env documentation is tracked. |
| **`tests/conftest.py`**, **`tests/factories.py`**, **`tests/fakes.py`**, **`tests/functions/routes/conftest.py`**, **`tests/cloud_tasks.py`** | Added fixtures `calendar_settings`, `clean_calendar_tables`, `queued_jobs`; `make_trip_calendar`; `FakeCalendarClient` and `RecordingJobDispatcher`; Cloud Tasks claim/env fixtures moved out of `test_internal_task_routes.py` so both internal-route test files share them. | Shared test doubles (DRY). `clean_calendar_tables` exists because the test database connection is shared, so rows committed by sync code would otherwise leak between tests. |
| **`tests/functions/routes/test_internal_task_routes.py`**, **`tests/unit/ai_tasks/test_dispatchers.py`**, **`tests/unit/realtime/test_change_tracker.py`** | Switched to the shared fixtures; added a test for `build_http_task` with a JSON body; five new listener tests (hear each changed row after commit, hear deletions, one record per row per commit, rollback discards, failing listener does not break the commit). | Regression cover for the refactors above. |
| **`features/api/apiSlice.ts`** (frontend) | Added `"CalendarSync"` to `tagTypes`. | RTK Query needs the tag registered before endpoints can provide/invalidate it. |
| **`pages/Settings.tsx`** (frontend) | Imported `CalendarSync` icon and `GoogleCalendarSettings`; added a fourth `SettingsCard` titled "Google Calendar" after Appearance. | Where users connect/disconnect, and where Google's redirect lands (`/settings?calendar=...`). |
| **`features/trips/components/TripSummary.tsx`** (frontend) | Imported `TripSyncMenuItem`; renders `{!anonTrip && <TripSyncMenuItem tripId={trip.id} />}` in the trip dropdown right after "Export to Word". | The per-trip on/off switch. Hidden for anonymous (code-link) trips because those users have no account to connect. Shown to viewers too (sync is one-way for them). |

---

## 3. Execution flows, step by step

Notation: **[SYNC]** happens inside the HTTP request the user is waiting on; **[ASYNC]** happens later in a Cloud Tasks
request. "Triggers next" says what causes the following step.

### Flow 0 (prerequisite): connecting and switching a trip on

1. **[SYNC]** `GoogleCalendarSettings.tsx` -> `useConnectCalendar` -> `POST /api/calendar/google/connect` (`calendar_routes.py::connect_route`). It stores `state` in the Flask session and returns the Google consent URL. The browser is sent there (`window.location.assign`).
2. The user approves. Google redirects the browser to `GOOGLE_CALENDAR_REDIRECT_URI` = `GET /api/calendar/google/callback?code=...&state=...`.
3. **[SYNC]** `callback_route`: `OAuthCallbackSchema` parses the query; `session.pop` the stored state and `compare_digest` it; `exchange_code_for_refresh_token(code)` (HTTP call to Google); `save_refresh_token` encrypts and inserts/updates `calendar_connections`; redirect to `{FRONTEND_URL}/settings?calendar=connected`.
4. `Settings.tsx` mounts, `useGetCalendarStatusQuery` fetches `GET /google/status`, `useConnectResultToast` shows the toast and strips the query param.
5. **[SYNC]** In a trip menu the user clicks "Sync to Google Calendar": `TripSyncMenuItem` -> `useToggleTripSync` -> `PUT /google/trips/<id>`. `enable_trip_sync` calls Google `calendars.insert` (name `TripTrack: <trip>`) and inserts a `trip_calendars` row; the route then `dispatch_job(BootstrapCalendarJob(id))`.
6. **[ASYNC]** `bootstrap_trip_calendar`: `push_trip` (upsert every event and flight; each creates a `calendar_links` row), commit; `pull_trip_calendar` (no sync token yet, so a full list; every returned event matches a link whose etag equals Google's, so they are all ignored; the call stores the first `sync_token`); `start_watch` (creates the webhook channel, stores `channel_*`); commit. From here on, Google can notify us.

### Flow 1: a user creates or edits an event in the app

1. **[SYNC]** Browser -> `PATCH /api/itineraries/<id>/events/<id>` -> `routes/event_routes.py::update_event_route` (unchanged) -> `services/events_service.py::update_event` -> `db.session.commit()`. Only admins/editors can do this (`itinerary_access_required`).
2. During the flush, SQLAlchemy's `after_flush` hook calls `realtime/change_tracker.py::collect_changes`. It sees a dirty `Event` (registered with `register_tracked_model(Event, "event")`) and stores `EntityChange(itinerary_id, "event", event_id, deleted=False)` in `session.info`. The row's `updated_at` was set to "now UTC" by `AuditMixin`'s `onupdate`.
3. **[SYNC]** After the commit succeeds, `after_commit` calls `emit_changes`: first the existing socket.io broadcast to the trip room, then `notify_listeners(records)`.
4. **[SYNC]** `notify_listeners` calls `change_listener.queue_push`, registered by `initialise_calendar_sync`. It keeps only entities with a mapper (`event`, `flight`) and calls `dispatch_job(PushChangesJob(changes))`.
5. **[SYNC]** `get_job_dispatcher()` -> in production `CloudTasksJobDispatcher.dispatch` -> `build_http_task(..., payload=job.to_payload())` -> `create_task` (a network call to Cloud Tasks; the task body is just ids). The HTTP response to the browser is then sent. If this step throws, `notify_listeners` logs and swallows it (the user's save already succeeded).
6. **[ASYNC]** Cloud Tasks POSTs `/api/internal/calendar-sync/jobs/push-changes` with a Google-signed token. `cloud_tasks_only` verifies it. `get_job_class("push-changes").from_payload(json)` rebuilds the job; `run_job` -> `PushChangesJob.run(google_client_for_user)` -> `push.push_changes`.
7. `push_changes` groups by trip, loads `trip_calendars_for_members(itinerary_id)` (everyone who enabled sync and is still a member, viewers included). For each, inside `isolate_user_failure`: `client_for(user_id)` decrypts that user's refresh token and builds a Google client.
8. `push_change` -> `mapper.load(event_id)` -> `upsert_remote`: `find_link` -> `_is_in_sync` false (the row's `updated_at` is newer than `link.synced_updated_at`) -> `EventMapper.to_google` -> `client.update_event` (Google `events.patch`) -> Google returns the new event with a new `etag` -> `record_sync` writes `link.etag` and `link.synced_updated_at = row.updated_at`.
9. `db.session.commit()` per member. DB change in the whole flow: only `calendar_links` rows. The commit's `after_commit` finds nothing tracked, so nothing loops.
10. **[ASYNC, later]** Google emits a webhook for our own patch. See Flow 2 steps 1-4; the pull ends at the etag check (`link.etag == event["etag"]`) and does nothing.

*Create* is the same with no link, so step 8 calls `client.insert_event` and `record_sync` creates the link. *Delete* is the same with `deleted=True`, so step 8 becomes `delete_remote` (Google `events.delete`, then `db.session.delete(link)`).

### Flow 2: a user edits or deletes an event in Google Calendar

1. Google detects the change on a calendar we subscribed to and sends `POST /api/calendar/google/webhook` to `GOOGLE_CALENDAR_WEBHOOK_URL`, with headers `X-Goog-Channel-ID`, `X-Goog-Channel-Token`, `X-Goog-Resource-State` and no event data.
2. **[SYNC]** `calendar_routes.py::webhook_route` -> `webhook.handle_notification`. `_find_trip_calendar` selects the `TripCalendar` by `channel_id` and `compare_digest`s the token; mismatch -> `UserNotAuthorisedError` (403). If `resource_state != "sync"` -> `dispatch_job(PullCalendarJob(trip_calendar.id))` (one `create_task` call). Return 200 at once, so Google considers the delivery successful.
3. **[ASYNC]** Cloud Tasks -> `/jobs/pull-calendar` -> `pull_trip_calendar`.
4. `_lock_trip_calendar` takes `SELECT ... FOR UPDATE` on the `trip_calendars` row. `member_role` is read: `None` (they left the trip) -> commit and stop.
5. `isolate_user_failure`: `client_for(user_id).list_events(google_calendar_id, sync_token)` -> Google `events.list(syncToken=...)` returns only events changed since that cursor plus a `nextSyncToken`. If Google says the token expired, `_list_events` retries with `None` (full list).
6. If the role is editor/admin, `_apply_all` runs `apply_google_event` for each event inside its own SAVEPOINT. Viewers skip this step entirely.
   - **Edited event** (`status` not cancelled, link found by `google_event_id`): `_update_from_google` -> etag differs (a human edited it) -> row found -> Google's `updated` is later than the row's `updated_at` -> `EventMapper.apply_google` copies name/address/description/times (times only if end > start) -> `obj.updated_by_id = calendar owner` -> flush -> `record_sync`.
   - **Deleted event** (`status == "cancelled"`): `_delete_from_google` drops the link, then `mapper.delete(obj)` because `EventMapper.deletable_from_google`. For a flight the link is dropped but the flight stays.
   - **New event** (no link): `_create_from_google` creates an `Event` with trip defaults and `created_by_id`/`updated_by_id` = owner, flush, `record_sync`.
7. `trip_calendar.sync_token = page.next_sync_token`; `db.session.commit()` (releases the row lock).
8. That commit triggers `after_commit` -> `queue_push` -> `PushChangesJob` for the changed rows. It propagates the edit to **other members'** Google calendars; for this user it is a no-op because `record_sync` already set `synced_updated_at = row.updated_at`. The same `after_commit` also sends the socket.io message, so other users' browsers refresh.

### Flow 3: the same event is modified in both places before sync happens

There is no merge. The rule is **whole-record, later timestamp wins**, with the two timestamps coming from two different clocks: Google's `updated` (Google's server) versus our row `updated_at` (set by Python `datetime.now(UTC)` on our server). Which side runs first matters only for the outcome's mechanics, not the result:

| Order | What happens | Winner |
|---|---|---|
| App edit at 10:00, Google edit at 10:05, **pull runs first** | `_update_from_google`: etags differ; Google `updated` (10:05) > row `updated_at` (10:00) -> `apply_google` overwrites the row; `record_sync` marks them equal. The delayed push finds the link in sync and skips. | **Google** (the app edit is silently overwritten) |
| App edit at 10:00, Google edit at 10:05, **push runs first** | `upsert_remote` sees `synced_updated_at < updated_at`, so `events.patch` overwrites Google with the app version and stores the new etag. The later webhook carries that new etag, which matches the link, so it is ignored. | **App** (the 10:05 Google edit is lost) |
| Google edit at 10:00, app edit at 10:05, **pull runs first** | `_update_from_google`: Google `updated` (10:00) <= row `updated_at` (10:05) -> ignored. The push then overwrites Google. | **App** |
| Google edit at 10:00, app edit at 10:05, **push runs first** | Same as the second row: push overwrites, echo ignored. | **App** |

Observations (verified by reading the code, not by running against Google): the outcome depends on whether the push or the pull
gets there first, not only on which edit was later, in the second row. That is a real inconsistency in "later edit wins". Also, because
`to_google` sends all five fields and `apply_google` copies all of them, a conflict on one field (time) overwrites unrelated fields
edited on the other side (title). Viewers cannot create this conflict through Google, because their pulls apply nothing.

How likely is the "pull runs first, app edit is lost" row? A push is enqueued the instant the app edit commits, so normally it
finishes in seconds and the Google edit simply arrives after it. The row mainly matters when the push is delayed (queue backlog) or
failed (see Flow 4), in which case the app row stays out of sync and a later Google edit overwrites it.

### Flow 4: synchronisation fails temporarily

What "fails" and what the code does:

| Failure | What the code does | Recovery |
|---|---|---|
| Google returns an error or times out during a **push** (`GoogleCalendarApiError`) | `isolate_user_failure` rolls back that member's work, logs an error and swallows it. The job route still answers 200. | The app row stays "out of sync" (`synced_updated_at < updated_at`). The next edit of that row pushes it, or the **daily reconcile** (`reconcile_trip_calendar` -> `push_trip`) pushes everything out of sync. **Cloud Tasks does not retry**, because the request did not fail. |
| Google fails during a **pull** | Same swallow. `sync_token` is only advanced after a successful apply, so it is unchanged. | The next webhook or the daily reconcile pulls again from the same cursor; nothing is lost. |
| User **revoked access** (Google `RefreshError` -> `GoogleAuthRevokedError`) | `handle_user_failure` -> `forget_user`: deletes the user's `trip_calendars` (and links) and `calendar_connections`. | The user reconnects from Settings. The frontend shows "not connected" on next status fetch. |
| **One malformed Google event** in a pull | That event's SAVEPOINT rolls back, the error is logged, the loop continues, the sync token still advances. | **Not retried**: that event is skipped until Google changes it again. (Weakness, see section 5.) |
| `update_event` on an event the user deleted in Google (404/410) | `upsert_remote` catches `GoogleEventGoneError` and inserts a fresh event; `record_sync` updates the link. | Automatic. |
| **Sync token expired** (Google 410) | `_list_events` retries with `sync_token=None` (full list). | Automatic. |
| **Webhook missed** (outage, channel expired, our server down) | Nothing notices at the time. | Daily `run_scheduled_sync`: `renew_expiring_channels` (re-creates channels expiring within 2 days or missing) and a `ReconcileCalendarJob` per calendar (pull + push). So drift is bounded by roughly one day. |
| **Enqueue fails** (Cloud Tasks unreachable in `queue_push`) | `notify_listeners` catches and logs. The user's save already succeeded. | The change is not pushed until the next edit or the daily reconcile. |
| **Exception outside `isolate_user_failure`** (bad JSON payload, DB error taking the row lock, unknown job type) | The route returns non-2xx. | This is the only case where the comment in `internal_calendar_routes.py` ("A non-2xx answer makes the queue deliver it again") applies. Retry count/backoff come from the Cloud Tasks queue configuration, which is not in this repo. |

The system's self-healing rests on one idea: **push and reconcile are state-based, not event-based.** `push_trip` does not replay what
was missed; it compares each row's `updated_at` against `synced_updated_at` and sends whatever differs.

### Flow 5: a user disconnects their Google account

1. **[SYNC]** `useDisconnectCalendar` -> `DELETE /api/calendar/google/connection` -> `disconnect_account(user_id, google_client_for_user)`.
2. For each of the user's `trip_calendars`: `stop_watch` -> Google `channels.stop` (errors "gone"/"revoked" are ignored), then the four `channel_*` columns are set to NULL in memory.
3. `revoke_token(read_refresh_token(user_id))` -> POST to Google's revoke endpoint, best-effort (network errors ignored).
4. `forget_user`: ORM-deletes every `TripCalendar` for the user (the `links` relationship cascades, so their `calendar_links` rows go too), deletes the `CalendarConnection`, commits.
5. **What survives:** the `TripTrack: ...` calendars and every event already pushed stay in the user's Google account. Nothing in the app's events/flights changes. Other members' syncs are untouched.
6. **In-flight jobs:** a queued `PullCalendarJob` finds no `TripCalendar` (`_lock_trip_calendar` returns `None`) and exits; a queued `PushChangesJob` no longer finds that member in `trip_calendars_for_members`. Google may still send a webhook for a channel it still thinks exists; `_find_trip_calendar` finds no row and answers 403 until the channel expires.
7. Frontend: `disconnectCalendar` invalidates `CalendarSync`, `getCalendarStatus` refetches, the card flips to "Connect Google Calendar", and the trip menu item becomes disabled.

Disabling a *single trip* (`DELETE /google/trips/<id>` -> `disable_trip_sync`) is the same but only for one `TripCalendar`, and it keeps the Google token.

---

## 4. The concepts that this implementation actually uses

### 4.1 OAuth 2.0 (authorization-code flow) and token refresh

- **What it is.** A way for a user to let *your server* act on their Google account without ever giving you their password. The user approves on Google's page; Google hands your server a one-time **code**; your server swaps the code for tokens.
  There are two kinds: a short-lived **access token** (about an hour, sent with every API call) and a long-lived **refresh token** (used to get new access tokens).
- **Why it is needed.** Sync must keep working while the user is not logged in (webhooks and daily jobs run with nobody present), so we need the refresh token.
- **Where in your code.**
  - Consent URL: `calendar_sync/oauth.py::build_authorization_url`. `access_type=offline` asks for a refresh token; `prompt=consent` forces Google to issue a new one every time. `scope` is `CALENDAR_SCOPE` (full Calendar access).
  - `state`: a random string created in `calendar_routes.py::connect_route`, kept in the Flask session, and compared in `callback_route`. It proves the callback belongs to the browser that started the flow (protects against forged callbacks). It is popped on first use, so it cannot be replayed (`test_the_callback_cannot_be_replayed`).
  - Code exchange: `oauth.py::exchange_code_for_refresh_token`. We keep **only the refresh token**, encrypted with Fernet (`crypto.py`) in `calendar_connections.encrypted_refresh_token` (`connections.py::save_refresh_token`).
  - Refresh: `client.py::build_credentials` builds `Credentials(token=None, refresh_token=..., token_uri=..., client_id, client_secret)`. With no access token present, the google-auth library fetches one from Google's token endpoint the first time the client makes a request (this is library behaviour I am relying on, not code in this repo). Because `google_client_for_user` builds a **new** client for each job, each job pays one refresh round trip. Nothing caches access tokens.
  - Revocation: if the user removes access in their Google account, the refresh fails with `RefreshError`; `client.py::_execute` raises `GoogleAuthRevokedError`; `failures.py::handle_user_failure` calls `forget_user`. When the user disconnects in the app, `oauth.py::revoke_token` tells Google to revoke.

### 4.2 Webhooks, polling and incremental synchronisation (how we learn about Google-side changes)

- **Webhook / push notification.** Instead of repeatedly asking Google "anything new?", we ask Google to call us. In Google Calendar this is a **watch channel**: we call `events.watch` with our public URL, a channel id and a secret token. Google then POSTs to our URL whenever the calendar changes. The POST carries only headers (`X-Goog-Channel-ID`, `X-Goog-Channel-Token`, `X-Goog-Resource-State`) and **no event data**, so a notification means "go and look".
  - Created in `watch.py::start_watch` (`client.watch_events`). The channel id is a UUID and the token is `secrets.token_urlsafe(32)`; both are stored on `trip_calendars`. Received in `calendar_routes.py::webhook_route` -> `webhook.py::handle_notification`.
  - Channels expire (this code asks for 7 days: `CHANNEL_TTL_SECONDS`). `channel_expires_at` is stored and `watch.renew_expiring_channels` renews anything expiring within `RENEW_WINDOW` (2 days). The first message after creation has state `sync` and is ignored (`INITIAL_STATE`).
- **Polling.** Notifications can be lost, so there is also a scheduled pull. Cloud Scheduler calls `/api/internal/calendar-sync/scheduled` daily; `scheduled.py::run_scheduled_sync` queues a `ReconcileCalendarJob` that calls `list_events` whether or not any webhook arrived. So the design is "webhook for speed, polling for correctness".
- **Incremental synchronisation.** Asking Google for the *entire* calendar each time is wasteful. Google can instead return only what changed since a cursor (see 4.4). `pull.py::pull_trip_calendar` does this via `client.list_events(calendar_id, sync_token)`.

### 4.3 External event IDs and mapping local rows to remote events

- **What and why.** An app `Event` with id 42 and a Google event with id `abc123xyz` are the same thing, but neither system knows the other's id. The integration needs its own mapping to decide, for each incoming or outgoing change, "which row is this?".
- **Where.** The `calendar_links` table (`models/calendar_model.py::CalendarLink`): `(trip_calendar_id, entity, entity_id) <-> google_event_id`. Looked up by `links.py::find_link` (app -> Google) and `find_link_by_google_event` (Google -> app). Google generates the event id on `events.insert`; we read it from the response in `record_sync`. We never choose Google ids.
- **Why per trip calendar.** Each member has their own Google calendar, so the same app row has a different Google event id for each member. Hence `trip_calendar_id` is part of the key.
- **Why `entity` is a string.** One link table serves both `events` and `flights`; the mapper registry (`mappers/registry.py`) turns the string into the right class.

### 4.4 Sync tokens, cursors and timestamps

There are five different "version markers" in this code and they are easy to confuse:

| Marker | Lives in | Set by | Used for |
|---|---|---|---|
| `trip_calendars.sync_token` | DB | Google (`nextSyncToken`), stored by `pull_trip_calendar` | **Cursor** for "give me only what changed since last time". Google can reject it as expired (410), then we do a full list. |
| `calendar_links.etag` | DB | Google (response of each insert/patch, or the event seen during a pull) | **Version stamp of the Google event** we last agreed on. If an incoming event has the same etag, nothing changed since our own write: it is an echo. |
| Google event `updated` | Google | Google | When Google last modified the event; compared with our row's `updated_at` to decide who is newer. |
| app row `updated_at` | `events`/`flights` | our app (`AuditMixin`, Python `datetime.now(UTC)` at flush) | When the app last modified the row. |
| `calendar_links.synced_updated_at` | DB | copied from the row's `updated_at` by `record_sync` | **The app version we last agreed on.** `push._is_in_sync` skips a push when it is `>=` the row's current `updated_at`. |

Plus `trip_calendars.channel_expires_at`, a plain expiry timestamp for the webhook channel.

### 4.5 Conflict resolution and loop prevention

Covered in detail in section 1.4 (table) and Flow 3. In one sentence each:
- **Conflicts:** compare timestamps, whole record, later wins (`pull._update_from_google`, `push._is_in_sync`). No field merging. Viewers are read-only toward the app.
- **Loops:** every write we make in either direction is immediately recorded in `calendar_links` (`record_sync`), so the notification/commit caused by that write is recognised (etag match, or `synced_updated_at >= updated_at`) and ignored.
  Deletes avoid loops by removing the link before or while deleting.

### 4.6 Retries, idempotency and duplicate prevention

- **Idempotency** means "doing the same thing twice leaves the same result". Pushes are idempotent *by state comparison*: running `push_trip` twice sends nothing the second time, because each row is "in sync". Pulls are idempotent through etag and timestamp checks, and a repeated "create" is blocked because after the first pass a link exists.
- **Duplicate prevention in the DB:** unique constraints on `calendar_links (trip_calendar_id, entity, entity_id)` and `(trip_calendar_id, google_event_id)`, and on `trip_calendars (user_id, itinerary_id)`. `enable_trip_sync` returns the existing calendar if there is one, so double-clicking is harmless.
- **Concurrency control:** `pull._lock_trip_calendar` (`SELECT ... FOR UPDATE`) serialises pulls of the same calendar. There is no equivalent lock for pushes (see section 5).
- **Self-repair:** `GoogleEventGoneError` on update -> re-insert (`push.upsert_remote`); expired sync token -> full list (`pull._list_events`); orphaned links -> `push._delete_orphaned_remotes`.
- **Retries:** what this code does is *not* retry by itself. Cloud Tasks retries a task when the endpoint returns non-2xx, but `isolate_user_failure` swallows Google errors so the endpoint returns 200 (see Flow 4). Recovery for those comes from the next edit or the daily reconcile. Retry counts/backoff are queue settings outside this repo.
- **Not implemented:** client-chosen event ids (which would make "insert" itself idempotent), task de-duplication (the calendar jobs are created with `name=None`, unlike `ai_tasks` which names tasks `ai-task-<id>` and ignores `AlreadyExists`), and an outbox (see 5.4).

### 4.7 Background workers and scheduling

- **Why:** Cloud Run throttles CPU once the HTTP response is sent, so a thread that continues after the response would crawl or stall. Work must therefore run *inside* an HTTP request. The project already solved this for AI tasks with **Cloud Tasks**: a managed queue that makes an HTTP call back into your service (authenticated with a Google-signed token), which is a full-speed request.
- **Pieces:**
  - A **job** is a small serialisable object (`jobs/calendar_jobs.py`), registered by `job_type` (`jobs/registry.py`).
  - A **dispatcher** hands a job to a transport: `CloudTasksJobDispatcher` (production), `LocalThreadJobDispatcher` (dev), `InlineJobDispatcher` (tests). Chosen in `jobs/dispatchers.py::get_job_dispatcher`.
  - The **worker endpoint** is `internal_calendar_routes.py::run_calendar_job_route`, protected by `@cloud_tasks_only`.
  - The **scheduler**: Cloud Scheduler (configured outside the repo, see the runbook) calls `/scheduled` daily; `run_scheduled_sync` fans out one reconcile job per calendar.
- **Producers:** `change_listener.queue_push` (edits), `webhook.handle_notification` (Google changes), `calendar_routes.enable_trip_route` (first sync), `scheduled.run_scheduled_sync` (daily).

### 4.8 Three database techniques you will see

- **Hooks on commit** (`after_flush`, `after_commit`, `after_rollback`) in `change_tracker.py`: collect what changed during a transaction, act only if it actually committed. `after_commit` cannot run SQL, which is why records are plain ids.
- **SAVEPOINT** (`db.session.begin_nested()`) in `pull._apply_all`: one event's failure rolls back only that event.
- **Row lock** (`with_for_update()`) in `pull._lock_trip_calendar`.

---

## 5. Overall assessment

### 5.1 How the whole integration works, in one paragraph

A user connects Google once (OAuth); the server keeps only an encrypted refresh token. Switching a trip on creates a dedicated Google
calendar for that user and trip, pushes every event and flight into it, takes an incremental-sync cursor, and subscribes to Google's
webhook for that calendar. A table, `calendar_links`, pairs each app row with its Google event and remembers the version of both
sides that last agreed. App edits are noticed by an extension of the existing realtime change tracker, which queues a background job
(Cloud Tasks) that pushes the latest state of those rows to every member's calendar. Google edits arrive as a content-free webhook that
queues a job that fetches the changes since the cursor and applies them, if the user is an editor or admin. Echoes of our own writes are
recognised and ignored using Google's etag and our timestamps; a daily job renews expiring webhooks and reconciles everything to catch
whatever notifications or pushes were lost.

### 5.2 What to read first (in this order)

1. `calendar_sync/pull.py` and `calendar_sync/push.py` (the two directions; roughly 220 lines in total).
2. `calendar_sync/links.py::record_sync` and `models/calendar_model.py::CalendarLink` (the shared state that makes both directions agree).
3. `realtime/change_tracker.py` (`collect_changes`, `emit_changes`, `EntityChange`): how app edits are detected.
4. `calendar_sync/jobs/` (`calendar_jobs.py`, `dispatchers.py`) and `routes/internal_calendar_routes.py`: how work leaves the request.
5. `calendar_sync/mappers/base.py` and `event_mapper.py`: how to add another entity (accommodations next).
6. `calendar_sync/watch.py`, `webhook.py`, `scheduled.py`: the "learn about Google changes" machinery.
7. `calendar_sync/failures.py`: it explains why almost nothing ever "fails" visibly.

### 5.3 Unintuitive design decisions, explained

- **Jobs carry ids, not data.** `PushChangesJob.changes` only holds `(itinerary_id, entity, entity_id, deleted)`. The job re-reads the row when it runs, so it always pushes the *latest* state, and several queued jobs for one row collapse into the same work. Cost: a row deleted and re-created could confuse it; practically ids are not reused.
- **"Is it in sync?" is a timestamp comparison, not a dirty flag.** There is no `needs_sync` column. The app row's own `updated_at` versus `calendar_links.synced_updated_at` is the flag, which is why daily reconcile can repair anything.
- **A pull intentionally triggers a push.** Applying a Google edit commits an `Event` change, the tracker queues a push, and that push is *wanted* for other members' calendars; the same machinery quietly no-ops for the originating user thanks to `record_sync`.
- **The change listener is not registered under `TESTING`** (`src/__init__.py::initialise_calendar_sync`). Tests call push/pull directly; so end-to-end wiring (commit -> listener -> job) is covered by smaller tests (`test_jobs.py::test_committed_event_and_flight_changes_are_queued_together`) rather than one full-stack test.
- **Bootstrap pushes, then pulls, then watches.** The pull in the middle takes the first sync cursor *after* our own events exist, and opening the channel last means no webhook arrives mid-bootstrap.
- **Viewers receive pushes but are never applied.** Their pull still runs and advances the sync token; it just does not call `_apply_all`.
- **Flights: Google can reschedule but not delete.** A flight cancelled in Google just loses its link; see 5.4 item 8 for the consequence.
- **Errors are swallowed on purpose** so one user cannot break others, at the price described in 5.4 item 2.
- **Naive datetimes.** Database columns are `DateTime` without timezone info, so values read back are naive; `mappers/times.py::ensure_utc` re-labels them UTC everywhere before comparing.
- **Cost model:** one edit means one Cloud Tasks call inside the request, one job, and one Google API call *per member who enabled sync*, each with a fresh token refresh.

### 5.4 Weaknesses, edge cases and gaps

Severity is my judgement. "Verified" = I traced it in the code; "Inferred" = depends on Google/MySQL behaviour I have not seen in this repo.

1. **Duplicate Google events are possible (medium; verified by reading, not reproduced).** Event inserts are not idempotent: `insert_event` sends no event id, and the link row is only committed after Google answers.
   - If a push inserts into Google and the following commit fails, or a later change in the same `push_changes` loop throws (the whole member's transaction is rolled back by `isolate_user_failure`), the link row is lost but the Google event stays; the next push inserts **another** copy.
   - Two `PushChangesJob`s for one row can run at the same time (e.g. create then quickly edit; Cloud Tasks runs tasks concurrently). Both can see "no link" and both insert; the second `record_sync` violates the unique constraint, rolls back, and leaves an orphan Google event. Pulls are locked (`FOR UPDATE`); pushes are not.
   - *Normally recommended:* send a deterministic Google event id derived from `(entity, entity_id)` so a second insert fails with 409 instead of duplicating, and/or lock the `trip_calendars` row during push.
2. **Transient Google failures are never retried by the queue (medium, verified).** `isolate_user_failure` swallows errors, so `run_calendar_job_route` returns 200. The docstring "A non-2xx answer makes the queue deliver it again" is only true for errors outside the isolation (bad payload, DB error). Recovery relies on the next edit or the daily reconcile (up to about a day of drift).
   *Normally recommended:* distinguish transient errors (429, 5xx, network) and let them fail the job so the queue retries with backoff; keep swallowing permanent ones.
3. **The enqueue is not transactional (medium, verified).** `queue_push` runs in `after_commit`; if Cloud Tasks is unreachable, `notify_listeners` logs and swallows, and the push is lost until reconcile. Also each edit request now includes a blocking call to Cloud Tasks.
   *Normally recommended:* a transactional outbox (write a "to push" row in the same transaction, have a worker drain it).
4. **A bad Google event is skipped permanently (low-medium, verified).** `_apply_all` logs and continues, then the sync token advances past it. It is only reconsidered if Google modifies it again or a full sync happens.
5. **If the user deletes the `TripTrack` calendar in Google, nothing repairs it (medium; Inferred for Google's exact response).** `client._execute` maps every 404/410 to `GoogleEventGoneError`. A push then gets "gone" on update, tries one insert, and fails again (caught and logged); a pull's `list_events` turns "gone" into `SyncTokenExpiredError`, retries with `None`, fails again. The `trip_calendars` row stays forever and keeps failing quietly; the UI still shows the trip as synced.
6. **Stale subscriptions after trips are deleted or members leave (low-medium; deletion case inferred).** Leaving a trip stops pushes and pulls for that user (`members.py`), but their `trip_calendars` row, `calendar_links` and Google channel remain until the channel expires; deleting a trip removes `trip_calendars` through the database cascade (`ondelete="CASCADE"`) without stopping Google's channel, so Google keeps POSTing to a webhook that answers 403 until it expires. Harmless but untidy, and the daily run keeps queuing reconcile jobs for stale leavers (they exit early) and `renew_expiring_channels` keeps renewing their webhook channels, because `trip_calendars_needing_channel` does not check membership.
7. **Conflict handling is coarse and slightly inconsistent (medium, verified).** Whole-record, not per field; and the winner depends on whether the push or the pull runs first when the edits are close together (Flow 3). Two different clocks are compared (Google's server vs our app server), so clock skew would flip close calls. MySQL `DATETIME` columns declared without fractional seconds likely store whole seconds (Inferred), which would make comparisons within one second ambiguous.
8. **Flights deleted in Google reappear in Google (low, verified).** `_delete_from_google` removes the link but keeps the flight. The next `push_trip` (daily reconcile) or next flight edit finds no link and inserts the flight again. This may be what you want ("app owns flights") but it is surprising.
9. **Viewer edits in Google are ignored but not reverted (low).** They stay in Google until the app row changes, at which point the app version overwrites them.
10. **Disconnect can fail because Google is down (low, verified).** `disconnect_account` only suppresses "gone"/"revoked" from `stop_watch`; a generic `GoogleCalendarApiError` surfaces as HTTP 502 and the account stays connected, even though the user only wants to forget it locally.
11. **Google quota/rate-limit errors are treated like any other error (low).** They are logged and dropped (see item 2); no backoff.
12. **Each job builds a new Google client and refreshes the access token (low, performance).** And one edit by one user triggers N API calls for N members who enabled sync.
13. **Webhook token comparison can raise on non-ASCII input (very low, Inferred).** `secrets.compare_digest` on two `str`s requires ASCII; a hostile header would produce a 500 instead of 403. The OAuth callback avoids this by encoding to bytes; `webhook.py` does not.
14. **`channel_token` is stored unencrypted (low).** It only authenticates webhook calls for one calendar, but unlike the refresh token it is plaintext in the database.
15. **OAuth callback depends on the session cookie being sent on the redirect from Google (Inferred, untested).** `callback_route` is `@login_required` and reads the session `state`. A top-level GET redirect normally carries the cookie, but cookie `SameSite`/domain settings in production decide it. Test this first in staging.
16. **Google API assumptions never exercised here (Inferred):** that `events.list` accepts the same `singleEvents=true` + `maxResults` together with `syncToken` on every call; the `ttl` param on `events.watch`; the `expiration` field being a millisecond string (`int(response["expiration"])`); that an expired sync token is HTTP 410. These come from my knowledge of Google's API, are covered only by tests against a stub, and are the first things to verify against a real account (the staging checklist in the PR lists the user-visible ones).
17. **Everything is tested against a fake client only.** The 1,216 backend tests exercise our logic faithfully, but none talks to Google, Cloud Tasks or MySQL row locks (tests run on SQLite, where `FOR UPDATE` is a no-op).

### 5.5 Where it could be simpler

- **`bootstrap_trip_calendar` and `reconcile_trip_calendar` overlap** (both do push + pull). Bootstrap could become "reconcile, then `start_watch`". Order differs today (bootstrap pushes first), and I have not checked whether reversing it for a brand-new empty calendar changes any behaviour, so treat that as an idea to test, not a certainty.
- **Two ways to learn about Google changes** (webhook + daily poll) are necessary, but they could share one entry point: the webhook already just means "run a pull"; `ReconcileCalendarJob` is "run a pull and a push". Keeping both is fine; just know they overlap.
- **`isolate_user_failure` is doing three jobs** (rollback, log, revoke handling) and hiding failures from the queue. Splitting "permanent, handle locally" from "transient, let it fail" (5.4 item 2) would make failure behaviour easier to reason about.
- **Small modules:** `members.py`, `links.py` and `crypto.py` are tiny but each has one clear job; merging them would not simplify anything.
- **Three dispatchers:** `InlineJobDispatcher` exists only for tests and local runs; `LocalThreadJobDispatcher` only for dev. They follow the existing `ai_tasks` pattern so I kept them, but they are the first things to drop if you want less code.

### 5.6 What I would do before relying on this in production

1. Run the staging checklist from the PR against a real Google account (connect, enable, edit both ways, delete both ways, revoke access).
2. Fix 5.4 items 1 and 2 (deterministic event ids; let transient errors fail the job).
3. Add one alert/metric on "calendar sync failed for user" log lines (today failures are only logged).
4. Decide the intended behaviour for deleted `TripTrack` calendars and for flights deleted in Google (items 5 and 8).
