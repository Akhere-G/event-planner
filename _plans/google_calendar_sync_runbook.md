# Google Calendar sync: setup runbook (step by step)

Do these parts in order. Parts 1 to 3 are one-off setup in Google's website. Part 4 onwards connects it to your deployed
backend. Part 9 is a checklist to prove it works. Part 10 is for fixing problems.

> **Honesty note.** None of this has been run against real Google. The Google Cloud console is redesigned often, so button
> and menu names below may be slightly different from what you see; the *idea* of each step stays the same. Where a detail is
> my best understanding rather than something I could check, it says **(unverified)**.

**What you will end up with**

| Thing | Value |
|---|---|
| Frontend / public site | `https://app.triptrack.uk` |
| Backend API (proxied under the same host) | `https://app.triptrack.uk/api/...` |
| OAuth callback (Google sends the user here) | `https://app.triptrack.uk/api/calendar/google/callback` |
| Webhook (Google sends change notices here) | `https://app.triptrack.uk/api/calendar/google/webhook` |
| Daily job endpoint (Cloud Scheduler calls this) | `<SERVICE_BASE_URL>/api/internal/calendar-sync/scheduled` |
| Background jobs | the existing Cloud Tasks queue used by the AI tasks |

**Words you will meet** (full glossary is in `google_calendar_sync_simple_guide.md`, Part 5): *OAuth client* = the
username/password of your app for Google; *scope* = the permission being asked for; *redirect URI* = where Google sends the
user back after they click Allow; *webhook* = a URL Google calls when something changes; *service account* = a robot identity.

---

## Part 0: Before you start

You need:
- Access to the **Google Cloud project** that hosts your backend (permission to edit it: role **Owner** or **Editor** is easiest).
- The Google account you will use for testing (your own Gmail is fine).
- Access to the **DNS settings** for `triptrack.uk` (probably the Cloudflare dashboard). Needed in Part 3.
- The `gcloud` command-line tool installed and logged in: run `gcloud auth login`, then check with `gcloud config list`.
- The AI-tasks Cloud Tasks setup already working (see `ai_tasks_gcp_runbook.md`). Calendar sync reuses the same queue, the same
  robot account and the same `SERVICE_BASE_URL`. **No new queue or service account is needed.**

Set these in your terminal once (change the values to yours). The later commands use them:

```sh
export PROJECT_ID=your-project-id               # shown at the top of the Google Cloud console
export REGION=europe-west2                      # the region of your Cloud Run service
export SERVICE=event-planner-backend            # your Cloud Run service name
export TASKS_SA=ai-tasks-invoker@${PROJECT_ID}.iam.gserviceaccount.com   # the existing robot account
export SERVICE_BASE_URL=https://YOUR-CLOUD-RUN-OR-API-URL   # EXACTLY the value already set on the service for the AI tasks
export APP_URL=https://app.triptrack.uk

gcloud config set project $PROJECT_ID
```

To see what `SERVICE_BASE_URL` is currently set to:

```sh
gcloud run services describe $SERVICE --region $REGION --format 'value(spec.template.spec.containers[0].env)'
```

---

## Part 1: Turn on the Google Calendar API

1. Open **https://console.cloud.google.com** and use the project picker at the top-left to pick your project.
2. Left menu (the "hamburger" icon at the top-left) -> **APIs & Services** -> **Library**.
3. In the search box type `Google Calendar API` and click the result called **Google Calendar API**.
4. Click the blue **Enable** button. Wait until the page shows "API enabled".

Or by command:

```sh
gcloud services enable calendar-json.googleapis.com
```

---

## Part 2: Create the Google login ("OAuth") setup

Google's newer console groups this under **Google Auth Platform**. Older consoles call the same thing **OAuth consent screen**
plus **Credentials**. The left menu on the Google Auth Platform page has: Overview, Branding, Audience, Clients, Data Access.

### 2.1 Branding (what users see on Google's "Allow?" page)

1. Left menu -> **APIs & Services** -> **OAuth consent screen** (or **Google Auth Platform**). If you see **Get started**, click it.
2. Fill in:
   - **App name:** `TripTrack`
   - **User support email:** pick your email from the drop-down.
3. **Audience:** choose **External** (this means "any Google account", needed because your users are not in a Google Workspace organisation).
4. **Contact information:** type your email address.
5. Tick the box agreeing to the Google API Services User Data Policy, click **Continue**, then **Create**.

### 2.2 Audience (who may use it)

1. Left menu -> **Audience**.
2. **Publishing status** will say **Testing**. Leave it on Testing for now.
3. Under **Test users** click **+ Add users**, type **your own Google email** (and anyone else who will test), click **Save**.

> **Important about "Testing" mode (unverified details):** only listed test users can connect; anyone else gets an "access
> blocked" error. Google also expires refresh tokens after about **7 days** for apps in Testing. When that happens the app
> notices (`GoogleAuthRevokedError`), deletes that user's connection, and the user has to click **Connect Google Calendar**
> again. This is expected during testing. See Part 8 to go live.

### 2.3 Data Access (the permission, called a "scope")

1. Left menu -> **Data Access**.
2. Click **Add or remove scopes**.
3. In the filter box type `Google Calendar API` (or paste `https://www.googleapis.com/auth/calendar.app.created`).
4. Tick the row whose scope is exactly **`https://www.googleapis.com/auth/calendar.app.created`** (description: "Make secondary Google calendars, and see, create, change, and delete events on them"). Untick the old `.../auth/calendar` row if it is ticked.
   Do **not** tick the "events", "readonly" or "calendar.app.created" ones; the app asks for this exact scope.
5. Click **Update**, then **Save** at the bottom of the page.

### 2.4 Create the OAuth client (this gives you the ID and secret)

1. Left menu -> **Clients** (older console: **APIs & Services** -> **Credentials** -> **+ Create credentials** -> **OAuth client ID**).
2. Click **+ Create client**.
3. **Application type:** choose **Web application**.
4. **Name:** `TripTrack backend` (only you see this).
5. **Authorised JavaScript origins:** leave **empty**. (Our app does not run Google code in the browser.)
6. **Authorised redirect URIs:** click **+ Add URI** and type exactly:
   ```
   https://app.triptrack.uk/api/calendar/google/callback
   ```
   Click **+ Add URI** again and add the local one (so you can test on your laptop):
   ```
   http://localhost:5001/api/calendar/google/callback
   ```
   (Change `5001` if your local backend uses another port.) Spelling, `https`, port and slashes must match what you put in
   `GOOGLE_CALENDAR_REDIRECT_URI` exactly, otherwise Google shows `redirect_uri_mismatch`.
7. Click **Create**.
8. A box appears with **Client ID** and **Client secret**. **Copy both into a safe place now** (a password manager). Google may
   not show the secret again later **(unverified)**; if you lose it you create a new one on the same page.
   The ID looks like `1234567890-abc123.apps.googleusercontent.com`.

---

## Part 3: Let Google send webhooks to your domain (domain verification)

Google only sends webhook notifications to domains it knows you own **(unverified: I believe this is required; it is the
most likely thing to need adjusting)**. You own `triptrack.uk`, so verify it.

### 3.1 Prove you own the domain (Search Console)

1. Open **https://search.google.com/search-console** signed in with the **same Google account** that owns the Cloud project.
2. Top-left property drop-down -> **+ Add property**.
3. Choose **Domain** (the left box), type `triptrack.uk`, click **Continue**.
4. Google shows a line like `google-site-verification=AbC123...`. Click **Copy**.
5. In a new tab open your DNS provider (probably **Cloudflare**: https://dash.cloudflare.com -> click `triptrack.uk` -> **DNS** -> **Records**).
6. Click **Add record** and fill in:
   - **Type:** `TXT`
   - **Name:** `@`
   - **Content:** paste the `google-site-verification=...` text
   - **TTL:** `Auto`
   - Click **Save**.
7. Go back to Search Console and click **Verify**. If it says "not yet", wait 5 minutes and click again.

### 3.2 Tell the Cloud project about the domain

1. Cloud console -> **APIs & Services** -> **Domain verification**.
2. Click **Add domain**, type `app.triptrack.uk` (or `triptrack.uk`; pick the one Google accepts), click **Add domain**.
3. It should show as verified because of 3.1. If it asks you to verify again, follow its prompt.

---

## Part 4: Check that your `/api` proxy lets Google's webhook through

Google's webhook is a `POST` with **no login and no cookies**. Your proxy must pass it straight to the backend (and not show a
bot-check page). Test with this command; it sends a **fake** notification:

```sh
curl -i -X POST https://app.triptrack.uk/api/calendar/google/webhook \
  -H "X-Goog-Channel-ID: test" -H "X-Goog-Channel-Token: test" -H "X-Goog-Resource-State: exists"
```

- **Good:** `HTTP/2 403` with a short JSON body such as `{"success": false, "message": "You are not authorised..."}`. That means your
  backend received it and refused the fake token. (If the new code is not deployed yet you will get `404`; deploy first, Part 6.)
- **Bad:** an HTML page, a Cloudflare "checking your browser" page, a `401`/`403` from the proxy itself, or a timeout. Fix the proxy
  (allow `POST` on `/api/calendar/google/webhook`, forward the `X-Goog-*` headers, turn off bot/challenge rules for that path) and test again.

---

## Part 5: Make the encryption key and collect all the values

The app encrypts each user's Google refresh token. Make the key (once, keep it forever; losing it makes everyone reconnect):

```sh
python3 -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

(If that says `No module named cryptography`, run it from the backend virtualenv, or `pip install cryptography` first.)
It prints one long line ending in `=`. Copy it.

You should now have these six values:

| Variable | Value |
|---|---|
| `GOOGLE_CALENDAR_CLIENT_ID` | from step 2.4 |
| `GOOGLE_CALENDAR_CLIENT_SECRET` | from step 2.4 |
| `GOOGLE_CALENDAR_REDIRECT_URI` | `https://app.triptrack.uk/api/calendar/google/callback` |
| `GOOGLE_CALENDAR_WEBHOOK_URL` | `https://app.triptrack.uk/api/calendar/google/webhook` |
| `CALENDAR_TOKEN_ENCRYPTION_KEY` | the key you just generated |
| `FRONTEND_URL` | `https://app.triptrack.uk` (**no trailing slash**) |

Do **not** change `SERVICE_BASE_URL`, `GCP_PROJECT`, `GCP_LOCATION`, `CLOUD_TASKS_QUEUE` or `CLOUD_TASKS_SERVICE_ACCOUNT`: the
calendar jobs reuse the AI-task values. `ENVIRONMENT=PROD` already makes the app use Cloud Tasks. `CALENDAR_JOB_DISPATCHER` is
optional and normally left unset.

---

## Part 6: Put the values on the backend and deploy

### Option A (simple): environment variables

**By clicking:**
1. Cloud console -> **Cloud Run** -> click your service (`event-planner-backend`).
2. Click **Edit & deploy new revision** (top).
3. Tab **Variables & secrets** -> section **Environment variables** -> **+ Add variable**. Add the six rows from the table above
   (Name on the left, Value on the right).
4. Scroll down and click **Deploy**.

**By command** (replace the placeholders; use single quotes so special characters are safe):

```sh
gcloud run services update $SERVICE --region $REGION \
  --update-env-vars 'GOOGLE_CALENDAR_CLIENT_ID=PASTE_ID' \
  --update-env-vars 'GOOGLE_CALENDAR_CLIENT_SECRET=PASTE_SECRET' \
  --update-env-vars 'GOOGLE_CALENDAR_REDIRECT_URI=https://app.triptrack.uk/api/calendar/google/callback' \
  --update-env-vars 'GOOGLE_CALENDAR_WEBHOOK_URL=https://app.triptrack.uk/api/calendar/google/webhook' \
  --update-env-vars 'CALENDAR_TOKEN_ENCRYPTION_KEY=PASTE_KEY' \
  --update-env-vars 'FRONTEND_URL=https://app.triptrack.uk'
```

### Option B (better for the two secrets): Secret Manager

Keeps the client secret and encryption key out of plain settings. Do this *instead of* putting those two in Option A.

```sh
gcloud services enable secretmanager.googleapis.com

printf %s 'PASTE_SECRET' | gcloud secrets create google-calendar-client-secret --data-file=-
printf %s 'PASTE_KEY'    | gcloud secrets create calendar-token-encryption-key --data-file=-

# the identity your backend runs as must be allowed to read them
export RUNTIME_SA=$(gcloud run services describe $SERVICE --region $REGION \
  --format 'value(spec.template.spec.serviceAccountName)')
for S in google-calendar-client-secret calendar-token-encryption-key; do
  gcloud secrets add-iam-policy-binding $S \
    --member "serviceAccount:$RUNTIME_SA" --role roles/secretmanager.secretAccessor
done

gcloud run services update $SERVICE --region $REGION \
  --update-secrets 'GOOGLE_CALENDAR_CLIENT_SECRET=google-calendar-client-secret:latest,CALENDAR_TOKEN_ENCRYPTION_KEY=calendar-token-encryption-key:latest'
```

(Then add the other four variables with the Option A command, leaving those two out.)

### The database migration

The feature adds three tables: `calendar_connections`, `trip_calendars`, `calendar_links` (migration `7f3a9c1d5b2e`,
which follows `c3d4e5f6a7b8`). Apply it **the same way you normally migrate production** (this repo's setup uses `flask db upgrade`
against the production database). Before you do:

1. Take a database backup/snapshot.
2. From the backend folder run `flask db heads`. It must list exactly one head: `7f3a9c1d5b2e`.
3. Run `flask db upgrade`.
4. Check: `flask db current` shows `7f3a9c1d5b2e`, and in MySQL `SHOW TABLES LIKE 'calendar%';` lists `calendar_connections` and `calendar_links`, and `SHOW TABLES LIKE 'trip_calendars';` lists that.

Then deploy the new backend revision and the new frontend (the Settings card and the trip menu item).

---

## Part 7: Daily safety-net job (Cloud Scheduler)

Why: Google's webhook subscriptions expire after about a week, and webhooks or pushes can occasionally be lost. Once a day this
job renews subscriptions and re-checks every synced calendar.

### 7.1 Turn on Cloud Scheduler

```sh
gcloud services enable cloudscheduler.googleapis.com
```

### 7.2 Create the job

**By clicking:**
1. Cloud console -> **Cloud Scheduler** -> **Create job**.
2. **Name:** `calendar-sync-daily`. **Region:** the same as your Cloud Run region. **Frequency:** `0 3 * * *` (every day at 03:00).
   **Timezone:** `Europe/London` (or yours). Click **Continue**.
3. **Target type:** `HTTP`. **URL:** `<SERVICE_BASE_URL>/api/internal/calendar-sync/scheduled`
   (use the **same host** as your `SERVICE_BASE_URL`). **HTTP method:** `POST`.
4. **Auth header:** choose **Add OIDC token**. **Service account:** `ai-tasks-invoker@<project>.iam.gserviceaccount.com`
   (the existing robot account). **Audience:** exactly your `SERVICE_BASE_URL` (no trailing slash). Click **Continue**, then **Create**.

**By command:**

```sh
gcloud scheduler jobs create http calendar-sync-daily \
  --location $REGION \
  --schedule "0 3 * * *" --time-zone "Europe/London" \
  --uri "${SERVICE_BASE_URL}/api/internal/calendar-sync/scheduled" \
  --http-method POST \
  --oidc-service-account-email $TASKS_SA \
  --oidc-token-audience "${SERVICE_BASE_URL}"
```

If this fails with a permission message about "actAs", give your own user permission to use that robot account, then retry **(unverified)**:

```sh
gcloud iam service-accounts add-iam-policy-binding $TASKS_SA \
  --member "user:YOUR_EMAIL" --role roles/iam.serviceAccountUser
```

### 7.3 Test it once

Console: Cloud Scheduler -> tick `calendar-sync-daily` -> **Force run**. Or: `gcloud scheduler jobs run calendar-sync-daily --location $REGION`.
Then Cloud Run logs should show `POST /api/internal/calendar-sync/scheduled` with status **200** and a log line like
`Renewed 0 channel(s), queued 0 calendar(s)`. A **401/403** means the token does not match: the audience must equal `SERVICE_BASE_URL`
and the account must equal `CLOUD_TASKS_SERVICE_ACCOUNT`.

> The queue's settings from the AI runbook also apply to calendar jobs: `max-concurrent-dispatches=10` and
> `max-dispatches-per-second=5`. That is enough for normal use. If calendars ever lag, raise them.

---

## Part 8: Going from "Testing" to everyone (later)

While the app is in **Testing**, only your listed test users can connect, and their connection lapses after about 7 days.
To let any user connect permanently (unverified details):
1. Cloud console -> **Google Auth Platform** -> **Audience** -> **Publish app**.
2. Because the calendar scope is a "sensitive" scope, Google requires a **verification** review: go to **Verification Center** and follow the steps.
   Typically you need a public **homepage**, a **privacy policy** page on your verified domain, a short **demo video** showing the
   Allow screen and how the data is used, and a written justification for the `calendar` scope.
3. Until it is approved, users see an "unverified app" warning and a cap on the number of users applies.

---

## Part 9: Prove it works (checklist)

Do these in order with your own Google account (listed as a test user), on production.

1. **Connect.** Log in to `https://app.triptrack.uk` -> **Settings** -> **Google Calendar** card -> **Connect Google Calendar**.
   Google asks you to choose an account. You may see "Google hasn't verified this app": click **Advanced** -> **Go to TripTrack (unsafe)**.
   Tick the calendar permission and click **Continue/Allow**. You land back on Settings with a "Google Calendar connected" message,
   and the card now shows a **Disconnect** button.
2. **Enable a trip.** Open a trip -> the **three-dots menu** on the trip header -> **Sync to Google Calendar**. A success message appears.
3. **See it in Google.** Open https://calendar.google.com. In the left sidebar under **My calendars** find **TripTrack: <trip name>**
   (tick its checkbox if it is hidden). Your trip's events and flights should appear within about a minute.
4. **App -> Google.** In the app edit an event's title. Within a minute the title changes in Google. Delete an event: it disappears from Google.
5. **Google -> app.** In Google edit an event's title or time. Within about a minute refresh the app: it changed. Create a new event in
   that calendar: it appears in the app. Delete one: it is removed from the app. (You must be an **admin or editor** of the trip.)
6. **Flights.** Move a flight's time in Google: the app updates the time. Delete a flight in Google: it **stays** in the app.
7. **Webhook is registered.** Run in MySQL (replace the trip id):
   ```sql
   SELECT id, user_id, google_calendar_id, channel_id, channel_expires_at, sync_token IS NOT NULL AS has_token
   FROM trip_calendars WHERE itinerary_id = 123;
   ```
   Good: `channel_id` is filled in and `channel_expires_at` is about 7 days in the future. If `channel_id` is empty, the
   webhook subscription failed: see Part 10, "channel_id is empty".
8. **Links exist.** `SELECT entity, entity_id, google_event_id FROM calendar_links WHERE trip_calendar_id = <id from step 7>;` has one row per synced event/flight.
9. **Disconnect.** Settings -> **Disconnect**. The card returns to **Connect**; the Google calendar and its events stay in Google.
10. **Daily job.** Run **Force run** (Part 7.3) after enabling sync again; logs show status 200.

To read backend logs: Cloud console -> **Logging** -> **Logs Explorer** -> query `resource.type="cloud_run_revision"` and add
`textPayload:"calendar"`; or `gcloud run services logs read $SERVICE --region $REGION --limit 200`.

---

## Part 10: When something goes wrong

| What you see | Likely cause | Fix |
|---|---|---|
| Google page: **Error 400: redirect_uri_mismatch** | the URL in `GOOGLE_CALENDAR_REDIRECT_URI` is not in the client's **Authorised redirect URIs** (or differs by a character) | Compare them letter by letter (https, host, `/api/calendar/google/callback`, no trailing slash). Edit in Part 2.4, wait a minute. |
| Google page: **Access blocked / Error 403: access_denied** | your Google account is not in **Test users** | Part 2.2 |
| App says **"Google Calendar sync is not configured on this server"** (HTTP 503) | one of the five required variables is missing or empty on the running revision | Check Part 6, redeploy |
| After Allow you land on `/settings?calendar=failed` | the login session was not sent on the return trip, the `state` did not match, or the code exchange failed | Check backend logs around the callback. Confirm the frontend and `/api` are on the same host (they are: `app.triptrack.uk`) and that you did not wait long on the Google page. Retry once. |
| Sync switches on but nothing appears in Google | job did not run | Cloud console -> **Cloud Tasks** -> your queue: are tasks stuck/failing? Check logs for `POST /api/internal/calendar-sync/jobs/...`; a `401` means the OIDC audience/service account does not match `SERVICE_BASE_URL` / `CLOUD_TASKS_SERVICE_ACCOUNT` |
| Events appear in Google but changes in Google never reach the app | webhook not registered or blocked | Run the Part 4 `curl` test; check `channel_id` (Part 9, step 7); check the domain is verified (Part 3) |
| **`channel_id` is empty** | Google refused `events.watch` (often domain not verified, or the URL not HTTPS/reachable) or the daily renewal has not run | Check logs for "Calendar sync failed for user"; fix Part 3 and Part 4; click **Force run** on the scheduler job (it creates missing channels) |
| User suddenly shows "Connect" again | Google revoked/expired their access (common after 7 days in Testing, or if they removed the app in their Google account) | They click Connect again |
| Duplicate event in Google | a known weakness (see `google_calendar_sync_explained.md`, section 5.4 item 1) | Delete the extra; if it recurs, tell me |
| Daily job returns 401 or 403 | audience or service account mismatch | Part 7.2: audience = `SERVICE_BASE_URL`, account = `CLOUD_TASKS_SERVICE_ACCOUNT` |

### Turning the feature off in an emergency

- Remove (or blank) `GOOGLE_CALENDAR_CLIENT_ID` on the Cloud Run service and redeploy: connecting, enabling sync and disconnecting then answer 503, and
  background pushes and pulls fail (they are logged, and nothing reaches Google). The status endpoint still answers, so the Settings card still shows
  its last state. Existing rows stay in the database. Put the variable back to resume.
- Pause the scheduler: `gcloud scheduler jobs pause calendar-sync-daily --location $REGION`.
- Users can also remove access themselves at https://myaccount.google.com/permissions.

---

## Part 11: Running it on your laptop (local development)

1. Backend `.env` (inside `event-planner-app-backend/`):
   ```sh
   GOOGLE_CALENDAR_CLIENT_ID=<same ID>
   GOOGLE_CALENDAR_CLIENT_SECRET=<same secret>
   GOOGLE_CALENDAR_REDIRECT_URI=http://localhost:5001/api/calendar/google/callback
   GOOGLE_CALENDAR_WEBHOOK_URL=https://YOUR-TUNNEL-HOST/api/calendar/google/webhook
   CALENDAR_TOKEN_ENCRYPTION_KEY=<a key from Part 5; a separate key for local is fine>
   FRONTEND_URL=http://localhost:5173
   ```
   (All five `GOOGLE_...`/key variables must be set, even locally, or every calendar request returns 503.)
2. Jobs run on a background thread automatically when `ENVIRONMENT` is not `PROD`; no Cloud Tasks setup is needed.
3. **Webhook tunnel.** Google cannot reach `localhost`. In a second terminal run one of:
   ```sh
   cloudflared tunnel --url http://localhost:5001
   # or
   ngrok http 5001
   ```
   Copy the `https://....` address it prints, put it in `GOOGLE_CALENDAR_WEBHOOK_URL` as shown above, and restart the backend.
   Tunnel addresses change each time, so update the variable each time. Google may refuse a tunnel domain that is not verified
   **(unverified)**; if so, local sync still works app -> Google and the manual catch-up, but Google -> app notices will not arrive.
4. Apply the migration locally the way you normally do for your dev database. (Do not point local migrations at a shared hosted database by accident.)
5. Start backend and frontend, then follow Part 9 from step 1 (use `http://localhost:5173`).
6. To force a catch-up locally without Cloud Scheduler, the daily endpoint requires a Cloud Tasks token, so it cannot be called by hand.
   Instead, trigger a push by editing an event in the app.
