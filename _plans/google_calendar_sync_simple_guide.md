# Google Calendar sync: the simple guide

(Companion to `google_calendar_sync_explained.md`, which has the deep detail. This one is the short version.
Git-ignored, like the other file in `_plans/`. Paths are inside `event-planner-app-backend/src/` unless they start with `features/` or
`pages/`, which are in the frontend `src/`.)

---

## Part 1: The big idea in 6 lines

1. Each user who turns sync on for a trip gets their own Google calendar called **"TripTrack: <trip name>"**.
2. When someone changes an event or flight **in the app**, the app tells Google (this is called a **push**).
3. When someone changes something **in Google Calendar**, Google pings the app, and the app goes and fetches the change (this is called a **pull**).
4. A table called **`calendar_links`** remembers "app event 42 is the same thing as Google event abc123", so both sides can find each other's copy.
5. None of this work happens while the user waits. The app puts a note on a **to-do list (a queue)** and a worker does it a moment later.
6. Once a day a safety-net job re-checks everything in case a ping or a push got lost.

---

## Part 2: What happens for each action, step by step

### 1. User connects to a calendar in the app

Goal: let our server act on the user's Google account. (Nothing is copied to Google yet.)

1. User clicks **Connect Google Calendar** (`features/googleCalendar/components/GoogleCalendarSettings.tsx`, on the Settings page).
2. The frontend calls `POST /api/calendar/google/connect` (`routes/calendar_routes.py` -> `connect_route`).
3. The backend makes a random secret string called `state`, saves it in the user's session, and builds a Google login URL (`calendar_sync/oauth.py` -> `build_authorization_url`). It sends that URL back.
4. The browser leaves our site and opens that Google page: "TripTrack wants to manage your calendar. Allow?"
5. User clicks Allow. Google sends the browser back to `GET /api/calendar/google/callback?code=...&state=...` (`calendar_routes.py` -> `callback_route`).
6. The backend checks `state` matches the one in the session (proves it's the same browser that started this).
7. The backend sends the `code` to Google and gets back a **refresh token** (`oauth.py` -> `exchange_code_for_refresh_token`).
8. The refresh token is encrypted and saved in the `calendar_connections` table (`calendar_sync/connections.py` -> `save_refresh_token`, using `crypto.py`).
9. The backend redirects the browser to `/settings?calendar=connected`. The page shows a "connected" toast (`hooks/useConnectResultToast.ts`).

**Then, per trip (this is what actually starts syncing):** in a trip's menu the user clicks **Sync to Google Calendar**.
1. `PUT /api/calendar/google/trips/<id>` -> `enable_trip_route` -> `calendar_sync/trip_sync.py` -> `enable_trip_sync`.
2. It asks Google to create the "TripTrack: ..." calendar and saves a row in `trip_calendars`.
3. It queues a **BootstrapCalendarJob**. The worker then: pushes every existing event and flight to Google, fetches Google's current state once (to get a bookmark, see Part 4), and asks Google to start sending webhooks (`calendar_sync/bootstrap.py`).

### 2. User creates an event / flight in the app

1. User saves a new event. The normal route runs (`routes/event_routes.py` -> `create_events_route` -> `services/events_service.py` -> `create_event`) and does `db.session.commit()`. Flights work the same way through their own route.
2. During that commit, the **change tracker** (`realtime/change_tracker.py`) notes "event #42 in trip #7 was created". It was already there for live browser updates; we extended it.
3. After the commit succeeds, the tracker tells every **listener** about it. Our listener is `calendar_sync/change_listener.py` -> `queue_push`.
4. `queue_push` puts a **PushChangesJob** on the queue (`calendar_sync/jobs/`). The note only contains ids, e.g. `{trip 7, event, 42, deleted: false}`. The user's request finishes here.
5. A moment later the queue calls our server back (`routes/internal_calendar_routes.py` -> `run_calendar_job_route`), which runs `calendar_sync/push.py` -> `push_changes`.
6. For every member of the trip who turned sync on, it loads event 42 fresh from the database and looks in `calendar_links`. No link exists, so it is new.
7. `mappers/event_mapper.py` (or `flight_mapper.py`) turns the row into Google's format (title, location, start, end).
8. `calendar_sync/client.py` -> `insert_event` creates it in that person's Google calendar. Google replies with its own id and a version stamp (`etag`).
9. `calendar_sync/links.py` -> `record_sync` saves a `calendar_links` row: "event 42 = Google event abc123, version E".

### 3. User updates an event / flight in the app

Steps 1 to 5 are identical to creating. The difference starts at step 6:

6. `push.py` -> `upsert_remote` finds the existing `calendar_links` row. It checks "has this row changed since we last synced it?" (`synced_updated_at` in the link vs `updated_at` on the event). Yes it has.
7. It converts the row to Google's format and calls `client.py` -> `update_event` (a "patch" on the existing Google event, using the id from the link).
8. `record_sync` saves the new Google version stamp and the new synced time into the link.

### 4. User deletes an event / flight in the app

1-3. Same start. The tracker notes "event 42 was **deleted**" (`deleted: true`). The job note carries that flag, because after deletion the row no longer exists to look at.
4. `push.py` -> `push_change` sees `deleted` -> `delete_remote`.
5. It finds the link, calls `client.py` -> `delete_event` for that Google event id, then deletes the `calendar_links` row.

### 5. User creates an event / flight on Google Calendar

(Webhook explained in Part 4. Short version: Google calls a URL of ours when something changes.)

1. User adds an event in their "TripTrack: ..." calendar in Google.
2. Google sends a small HTTP request to `POST /api/calendar/google/webhook` (`calendar_routes.py` -> `webhook_route`). It says **"something changed in channel X, here is the secret token"**. It does **not** say what changed.
3. `calendar_sync/webhook.py` -> `handle_notification` finds the matching `trip_calendars` row by channel id and checks the secret token. Wrong token = rejected.
4. It queues a **PullCalendarJob** and returns "OK" straight away (Google wants a fast reply).
5. The worker runs `calendar_sync/pull.py` -> `pull_trip_calendar`. It locks the `trip_calendars` row so two pulls can't collide.
6. It asks Google: "give me everything changed since my bookmark" (`client.py` -> `list_events`, using `trip_calendars.sync_token`).
7. Only if the user is an **admin or editor** in that trip is anything applied. (Viewers are one-way: app to Google only.)
8. For the new Google event there is no `calendar_links` row, so it is new. `pull.py` -> `_create_from_google` creates a new **Event** in our database (`mappers/event_mapper.py` -> `create_from_google`), then saves a link.
9. The new bookmark is saved to `trip_calendars.sync_token` and the transaction commits.
10. That commit goes through the change tracker too, so a push job is queued to copy the new event into **other members'** Google calendars. For this user it does nothing (already linked).

**Important:** anything created in Google becomes an **Event** in the app. Flights cannot be created from Google.

### 6. User updates an event / flight on Google Calendar

Steps 1 to 6 are the same as above (ping, queue, pull). Then for each changed Google event:

7. A `calendar_links` row exists. `pull.py` -> `_update_from_google` runs two checks:
   - **Is it just our own change coming back?** If Google's version stamp (`etag`) equals the one saved in the link, we ignore it.
   - **Is the app's copy newer?** If Google's `updated` time is older than the app row's `updated_at`, we ignore it.
8. Otherwise it applies the change: for an **event**, title, location, description and times are copied onto the row. For a **flight**, only the **times** are copied (flight details belong to the app). `record_sync` updates the link.
9. Commit, which queues a push to the other members, same as before.

### 7. User deletes an event / flight on Google Calendar

Steps 1 to 6 are the same. Then:

7. The deleted event comes back from Google marked `status: "cancelled"`.
8. `pull.py` -> `_delete_from_google` deletes the `calendar_links` row first (so we don't try to delete it in Google again).
9. For an **event**: the row is deleted from our database. That commit queues a push which deletes the copies in **other members'** Google calendars.
10. For a **flight**: the flight is **kept**. Only the link is removed. The next time that flight is pushed (when it is next edited, or in the daily safety-net job), it is created in Google again.

### Why doesn't it loop forever?

When we push to Google, Google also pings us about that change. We would then pull our own change and push it back, forever. Two guards stop it:
- After every push, the link stores Google's version stamp. When our own change comes back, the stamp matches, so we ignore it.
- After every pull, the link stores the row's `updated_at`. The push that the commit triggers sees "already up to date" and does nothing for that user.

---

## Part 3: Simple flowcharts

### 3.1 Data flow (what moves where)

```
        APP -> GOOGLE                                    GOOGLE -> APP

  user edits in app                                user edits in Google
        |                                                  |
        v                                                  v
  our database (events, flights)                   Google sends "something changed"
        |                                          (no details) to our webhook URL
        v                                                  |
  change tracker notices the commit                        v
        |                                          to-do list: "pull this calendar"
        v                                                  |
  to-do list: "push these ids"                             v
        |                                          worker asks Google:
        v                                          "what changed since my bookmark?"
  worker reads the rows fresh                              |
  and sends them to Google                                 v
        |                                          worker updates our database
        v                                                  |
  Google calendar is updated                               v
                                                   (and that commit goes through the
                  BOTH SIDES SHARE                  change tracker, so other members'
                  the calendar_links table          Google calendars get updated too)
```

### 3.2 Function calls: app creates / updates / deletes (push)

```
routes/event_routes.py
  create/update/delete route
        |
services/events_service.py
  create_event / update_event / delete_event  --> db.session.commit()
        |
realtime/change_tracker.py
  collect_changes()   (while saving: "event 42 changed")
  emit_changes()      (after commit: tell the listeners)
        |
calendar_sync/change_listener.py
  queue_push()
        |
calendar_sync/jobs/__init__.py
  dispatch_job(PushChangesJob)  ----->  queue (Cloud Tasks, or a thread locally)
                                              |
routes/internal_calendar_routes.py            |
  run_calendar_job_route()  <-----------------+
        |
calendar_sync/push.py
  push_changes() -> push_change()
        |                   |
        |                   +-- deleted? --> delete_remote() --> client.delete_event()
        |
        +-- otherwise --> upsert_remote()
                            |-- mappers/*  to_google()        (row -> Google format)
                            |-- client.py  insert_event()  or  update_event()
                            +-- links.py   record_sync()      (save the pairing)
```

### 3.3 Function calls: Google creates / updates / deletes (pull)

```
Google  --POST-->  routes/calendar_routes.py  webhook_route()
                          |
                   calendar_sync/webhook.py  handle_notification()
                          |   (check channel id + secret token)
                          |
                   calendar_sync/jobs/__init__.py  dispatch_job(PullCalendarJob)
                          |                               ----> queue
                          |                                       |
                   routes/internal_calendar_routes.py  <----------+
                          |
                   calendar_sync/pull.py  pull_trip_calendar()
                          |-- client.py  list_events(sync_token)   "what changed?"
                          |
                          +-- for each changed Google event: apply_google_event()
                                 |
                                 |-- cancelled?  --> _delete_from_google()
                                 |-- no link?    --> _create_from_google()   (always makes an Event)
                                 +-- has link?   --> _update_from_google()
                                                        (ignore our own echo; ignore if app is newer;
                                                         else mappers/* apply_google())
                          |
                   save new sync_token, commit  --> change tracker --> push to other members
```

### 3.4 Connecting (OAuth)

```
browser --POST /connect--> calendar_routes.connect_route --> oauth.build_authorization_url
browser <----- Google login URL -----+
browser ----- user clicks Allow on Google -----> Google
Google --redirect /callback?code=..--> calendar_routes.callback_route
                                          |-- oauth.exchange_code_for_refresh_token  (asks Google)
                                          +-- connections.save_refresh_token (encrypts, saves)
browser <-- redirect to /settings?calendar=connected
```

---

## Part 4: The key concepts, simply

### What is a webhook?

Normally **you** call an API: your code asks a server a question and gets an answer. A webhook is the reverse: **the other service calls
you** when something happens.

Analogy: **polling** is walking to the door every minute to see if the courier arrived. A **webhook** is a doorbell.

For us: we tell Google, "when this calendar changes, send a POST request to `https://our-server/api/calendar/google/webhook`." Google
then calls that URL whenever someone edits the calendar. That URL is just a normal Flask route (`webhook_route`).
Two details:
- Google's call carries **no details** about the change, only "something changed". So our code then asks Google what changed.
- The URL is public, so anyone could call it. Each subscription ("channel") has a random secret token that Google sends back with
  every call; `webhook.py` rejects calls with the wrong one.
- Subscriptions expire after about a week, so a daily job renews them (`watch.py`).
- Google can't reach `localhost`, so locally you need a tunnel (ngrok etc.).

### What is the "event listener" system (the change tracker)?

It is the **observer pattern**: one part of the code announces "something happened" and other parts sign up to hear about it, without
the announcer knowing who they are.

Analogy: a newsletter. The publisher doesn't know the subscribers; subscribers just register.

In this app:
- SQLAlchemy lets you hook into the database session: "run this function whenever a flush or a commit happens" (`after_flush`, `after_commit`).
- `realtime/change_tracker.py` uses those hooks. While saving it records "which rows changed". After the commit succeeds it announces the list.
- It originally told the browser (live updates). We added a way to register more listeners (`register_change_listener`), and signed up
  `queue_push`. So **any** code that saves an event or flight triggers a calendar push, without the event routes knowing the calendar feature exists.
- Why "after commit"? We only want to tell Google about changes that really got saved.

Think of it as a database trigger, but written in Python and running in the app.

### Background jobs and the queue

Pushing to Google takes time and can fail, and we don't want the user's "Save" to wait for it. So the request just adds a note to a
**queue** ("push these ids") and returns. A worker does the real work in a separate request.

On Google Cloud Run (where this app runs) the server is slowed down as soon as a response is sent, so a normal background thread would
be unreliable. The queue (Google Cloud Tasks) solves that by making a fresh HTTP call back into our server, where the work runs at full
speed. The same setup already exists for the AI tasks.

Locally there is no queue: a thread does the work (`jobs/dispatchers.py` chooses which).

The note contains only **ids**, not the data. The worker reads the latest data when it runs, so it never sends stale information.

### OAuth and tokens

OAuth is how a user lets our server use their Google account **without giving us their password**. It is like a valet key: it opens
only what you allow (the calendar), and the user can cancel it any time.

- The user approves on Google's own page. Google gives our server a one-time **code**.
- We swap the code for a **refresh token**: a long-lived secret that lets us get short-lived **access tokens**. Each Google API call needs an access token.
- We store only the refresh token, **encrypted**, in `calendar_connections`.
- Why we need it: webhooks and daily jobs run while the user isn't logged in.
- The `state` value in the connect step is a one-time secret that stops someone tricking a user's browser into a fake callback.

### The `calendar_links` table (mapping ids)

Our event has id 42. Google's copy has an id like `abc123xyz`. The two systems don't know each other's ids, so `calendar_links`
is a lookup table: `(trip calendar, "event", 42) <-> google_event_id`. Every push and pull starts by looking something up in it.
It also stores two "version" values, which the next two concepts explain.

### Sync token (a bookmark)

Asking Google for the whole calendar every time is wasteful. Google gives back a **sync token** with each answer. Next time we send it
back and Google replies with only what changed since then. It is saved in `trip_calendars.sync_token`. If Google says the token is too
old, we just fetch everything once and get a fresh one.

### etag (a fingerprint of a version)

Every time an event is changed, Google gives it a new `etag`. After we push, we save the etag Google returned. When Google later pings us
about that same change, the etag matches what we saved, so we know "that's just us" and ignore it. That is the main loop breaker.

### Conflicts (edited in both places)

There is no merging. The **later edit wins**, by comparing timestamps: Google's `updated` against our row's `updated_at`. It replaces the
whole event, not individual fields. Because this depends on which job happens to run first when edits are very close together, the
result can occasionally surprise you. (Detail in the other document.)

### Roles

Everyone in a trip gets pushes (even viewers). Only admins and editors can change the app **from** Google. Viewers' Google edits are ignored.

### The daily safety-net job

Pings can be lost and pushes can fail. Once a day a Cloud Scheduler job calls our server, which renews the webhook subscriptions and
queues a "reconcile" for each calendar: pull what Google has, then push anything in the app that never reached Google. This works
because it doesn't replay missed events; it just compares "is the app row newer than what we last synced?" and fixes any difference.

---

## Part 5: Glossary of cloud and Google terms (for someone who knows CRUD apps)

Each entry: **what it is**, then **in this app**. Terms are grouped so related ones sit together.

### A. Logging in with Google (OAuth)

**API**
A set of URLs you can call from code to do things in another service. Like your own Flask routes, but belonging to Google.
*In this app:* we call the Google Calendar API to create calendars and events (`calendar_sync/client.py`).

**OAuth (OAuth 2.0)**
The standard way for a user to let your app use their account on another service **without giving you their password**. Like a valet key:
it starts the car but can't open the boot, and the owner can take it back whenever they like.
*In this app:* the "Connect Google Calendar" button starts OAuth (`calendar_sync/oauth.py`).

**Scope**
A permission label that says **what** the user is allowing. Different scopes give different access (read-only calendar, full calendar, email, and so on).
Google shows the scopes to the user on the approval screen, so ask for as little as you need.
*In this app:* one scope, `https://www.googleapis.com/auth/calendar.app.created` ("create secondary calendars and manage events on them"), set as `CALENDAR_SCOPE` in `calendar_sync/settings.py`. It only reaches calendars the app created itself.
It does not let us read the user's email or anything else.

**Google Cloud project**
A folder in Google's cloud console that holds all your settings, credentials and billing for one app. APIs are switched on per project.
*In this app:* you enable the "Google Calendar API" in it and create the login credentials in it.

**OAuth consent screen**
The page you configure in Google Cloud that users see when approving: app name, the scopes, who can use it. While the app is in "Testing"
mode only the Google accounts you list as test users can connect.

**Client ID and client secret**
The username and password of **your app** (not the user), issued by Google when you create an "OAuth client". The ID is public-ish; the secret must stay private.
*In this app:* `GOOGLE_CALENDAR_CLIENT_ID` and `GOOGLE_CALENDAR_CLIENT_SECRET` in `.env`.

**Redirect URI**
The URL Google sends the user back to after they click Allow. You must register the exact same URL in Google Cloud, or Google refuses.
*In this app:* `GOOGLE_CALENDAR_REDIRECT_URI`, which points at `/api/calendar/google/callback` (`routes/calendar_routes.py`).

**Authorization code**
A one-time voucher Google puts in the redirect URL (`?code=...`). It proves the user said yes. Useless on its own; your server swaps it for tokens.
*In this app:* `exchange_code_for_refresh_token` in `oauth.py`.

**Access token**
A short-lived key (about an hour) that you send with each API call to prove you're allowed. Like a day pass.
*In this app:* never stored; the Google library fetches a fresh one automatically when needed.

**Refresh token**
A long-lived secret whose only job is to get new access tokens. Like a membership card you swap for day passes. It lasts until the user revokes access.
*In this app:* the one thing we store, encrypted, in `calendar_connections`. We need it because webhooks and daily jobs run when the user is not logged in.

**`state`**
A random string we make before sending the user to Google and check when they come back. It stops an attacker tricking someone's browser into
completing a login the attacker started. *In this app:* `connect_route` saves it in the session; `callback_route` checks it.

**Revoking access**
The user removing the app from their Google account settings (or us doing it when they click Disconnect). Afterwards the refresh token stops working.
*In this app:* Google then fails our requests, and `failures.py` deletes the user's connection so they can reconnect.

**Encryption key (Fernet)**
A secret we use to scramble the refresh token before saving it, so a leaked database backup doesn't leak Google access.
*In this app:* `CALENDAR_TOKEN_ENCRYPTION_KEY` and `calendar_sync/crypto.py`. Lose the key and users must reconnect.

### B. Running in the cloud (Google Cloud)

**Cloud Run**
Where the backend runs. You hand Google a container and it runs it, starting more copies when traffic is high and fewer when quiet.
Two consequences that matter here: (1) there can be **several copies running at once**, so code can't rely on in-memory state or a local lock;
(2) once a request has been answered, the CPU is throttled, so work started "in the background" afterwards crawls or stalls.
*In this app:* both consequences shaped the design (database row lock in `pull.py`; a queue instead of threads).

**Environment variable ("env var")**
A setting supplied outside the code, like a key-value pair. Your `.env` file does this locally; in production you set them on the Cloud Run service.
*In this app:* all the Google keys, the encryption key and the Cloud Tasks settings.

**Secret Manager**
Google's safe for secrets (client secret, encryption key). The service reads them at start-up instead of keeping them in plain text config.
The runbook recommends it; the code itself just reads env vars.

**Service account**
A "robot user" in Google Cloud: an identity for software, with its own email address and its own permissions. Not a person's account.
*In this app:* Cloud Tasks and Cloud Scheduler call our server **as** a service account (`CLOUD_TASKS_SERVICE_ACCOUNT`).

**IAM (permissions)**
Google Cloud's permission system: "this identity may do that action on that thing". For example, the robot account needs permission ("Cloud Run
Invoker") to call our service. Set up once, from the runbook's commands.

**Task and queue (Cloud Tasks)**
A **queue** is a to-do list. A **task** is one item on it. Here each task says "make an HTTP POST to this URL with this small JSON body".
Cloud Tasks keeps the list, delivers the call (soon after, not instantly), and if the call fails it can try again later.
Think of it as a postal service for background work: you drop a letter in, and it arrives at your own server a moment later.
*In this app:* every sync job (`PushChangesJob`, `PullCalendarJob`, `BootstrapCalendarJob`, `ReconcileCalendarJob`) is one task, created in
`calendar_sync/jobs/dispatchers.py` and `ai_tasks/dispatchers/http_task.py`. The same queue is shared with the AI tasks. Locally there is no queue;
a thread does the work instead.

**Job**
Our name for what is inside a task: a small object like `PushChangesJob(changes=[...])` with a `run()` method. It is turned into JSON to travel
and back into an object when it arrives (`calendar_sync/jobs/`).

**Worker endpoint**
An ordinary route that does the work when a task arrives. *In this app:* `POST /api/internal/calendar-sync/jobs/<job_type>`
(`routes/internal_calendar_routes.py`). "Internal" means only the queue should call it, never browsers.

**Scheduler (Cloud Scheduler)**
A cron job as a service: "call this URL every day at 03:00". It doesn't run code itself, it just makes the HTTP call.
*In this app:* one job calls `POST /api/internal/calendar-sync/scheduled` daily. That route renews expiring webhook subscriptions and queues a catch-up
for every calendar (`calendar_sync/scheduled.py`). The scheduler is **set up in Google Cloud, not in this repo** (commands are in the runbook).

**OIDC token (how our server knows a call is really from Cloud Tasks or Scheduler)**
Because the internal routes are on the public internet, they need proof of who is calling. Cloud Tasks and Cloud Scheduler attach a signed ID
token (a JWT) issued for the service account. Our server checks the signature with Google and checks that the email is the expected service account.
*In this app:* `middleware/cloud_tasks_auth.py` -> `cloud_tasks_only` guards both internal routes. The settings it checks are `SERVICE_BASE_URL`
(the token's "audience", meaning who the token is meant for) and `CLOUD_TASKS_SERVICE_ACCOUNT`.

**Dispatcher**
Our code's word for "the thing that hands a job to some transport". Three choices: Cloud Tasks (production), a background thread (local development),
or "run it right now" (tests). Chosen by `get_job_dispatcher()` using the `CALENDAR_JOB_DISPATCHER` env var, else by environment.

**`ENVIRONMENT=PROD`**
The env var that makes the app pick Cloud Tasks by default. Anything else (such as your laptop) uses threads.

### C. The sync vocabulary in one place

**Webhook** A URL on your server that another service calls when something happens (a doorbell instead of checking the door). Here: `/api/calendar/google/webhook`.

**Watch channel** Google's name for a webhook subscription on one calendar. Has an id, a secret token and an expiry (about a week). Stored in `trip_calendars`; renewed by the daily job.

**Tunnel (ngrok, Cloudflare Tunnel)** A tool that gives your laptop a temporary public HTTPS address, so Google can reach your local server's webhook.

**Push / pull** Push = we send our changes to Google. Pull = we ask Google what changed and copy it into our database.

**Sync token** A bookmark from Google that means "I've seen everything up to here", so the next request returns only newer changes.

**etag** A fingerprint of one version of a Google event. Same etag as last time means unchanged, or "that change was ours".

**Event listener** One part of the code announcing "something was saved" and other parts subscribing to hear it. Here the change tracker announces, `queue_push` listens.

**Reconcile** A catch-up that pulls from Google, then pushes anything the app has that Google lacks. Runs daily as a safety net.

**Idempotent** Safe to run twice: the second run changes nothing. Most of the sync is built so, which is why the daily catch-up can't make a mess.

**Quota / rate limit** Google caps how many API calls you can make per minute or day. Too many calls get error responses. The code does not currently back off on them (see section 5.4 in the detailed doc).

### D. How the pieces fit together, in one picture

```
 Google Cloud project
 |
 |-- Google Calendar API  (enabled)        <-- we call it with an access token
 |-- OAuth client (id + secret, redirect URI, consent screen with the scope)
 |-- Cloud Run service    = our Flask backend (several copies, CPU throttled after replying)
 |-- Cloud Tasks queue    = to-do list of "call this URL with this JSON"
 |-- Cloud Scheduler job  = alarm clock that calls /scheduled once a day
 `-- Service account      = robot identity; Tasks and Scheduler sign their calls with it
                              |
                              v
        our internal routes check that signature (cloud_tasks_only) before doing any work
```

---

## Cheat sheet: where do I look?

| I want to understand... | Open |
|---|---|
| How an app change is detected | `realtime/change_tracker.py` then `calendar_sync/change_listener.py` |
| How the app updates Google | `calendar_sync/push.py` |
| How Google updates the app | `calendar_sync/pull.py` |
| How an event becomes a Google event | `calendar_sync/mappers/event_mapper.py` |
| How the two sides stay paired | `calendar_sync/links.py` and `models/calendar_model.py` |
| How background work is queued | `calendar_sync/jobs/` |
| What the API endpoints are | `routes/calendar_routes.py` (public) and `routes/internal_calendar_routes.py` (queue and scheduler only) |
| What the UI does | `features/googleCalendar/` (frontend) |
