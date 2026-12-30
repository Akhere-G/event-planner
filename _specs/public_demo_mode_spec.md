# Engineering Specification: Public Demo Mode

This document specifies adding a public "Try the demo" entry point to
TripTrack: a visitor clicks a button with no account, is logged in as a
shared, pre-seeded demo user via the existing session-cookie auth mechanism,
and lands in the normal authenticated app with full read/write access to a
realistic sample trip. It also specifies the idempotent seed/reset script
that creates and restores that demo user's data.

No implementation has been done yet — this is the plan for a future session
to execute.

---

## 1. Current-State Summary

### 1.1 User model (`event-planner-app-backend/src/models/user_model.py`)

```python
class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    password: Mapped[str] = mapped_column(String(256))
    itinerary_memberships: Mapped[List["ItineraryUser"]] = relationship(...)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=...)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=..., onupdate=...)
```

No boolean flags exist today (no `is_admin`, `is_verified`, etc.) — a clean
slate for `is_demo`. `User` does **not** use `AuditMixin`.

### 1.2 Trip data graph

`Itinerary` (table `itineraries`, in `itinerary_model.py`) is the trip entity.
It has **no direct owner FK** — ownership/membership is modeled through the
`ItineraryUser` join table (`role`: admin/editor/viewer) and tracked via
`AuditMixin`'s `created_by_id`/`updated_by_id` (both `ondelete="SET NULL"`).

Children of `Itinerary`, all FK'd on `itinerary_id` with `ondelete="CASCADE"`
at the DB level and `cascade="all, delete-orphan"` in the ORM relationship:

| Model | Table | Notes |
|---|---|---|
| `ItineraryUser` | `itinerary_users` | also FK's `user_id` `ondelete="CASCADE"` |
| `Event` | `events` | |
| `Accommodation` | `accommodations` | |
| `Invite` | `itinerary_invitations` | matched by email, not `user_id` |
| `Wishlist` | `wishlist_categories` | → `WishlistItem` → `WishlistItemVote`, each cascading further |
| `PackingItem` | `packing_items` | `owner_id` FK `ondelete="CASCADE"`, `checked_by_id` FK `ondelete="SET NULL"` |

**Key fact driving the reset design:** deleting an `Itinerary` row cascades
through its *entire* subtree. Deleting a `User` row does **not** cascade into
trips they created (audit FKs are `SET NULL`) — it only cascades
`ItineraryUser` memberships, `WishlistItemVote`s, and owned `PackingItem`s
across *any* itinerary. Because of this asymmetry, a demo reset must delete
`Itinerary` rows directly (never the `User` row) to safely and completely wipe
"the demo user's trip" without needing to reason about every other table.

`Notification` and `NotificationSubscription` (`notification_model.py`) are
**user-scoped, not itinerary-scoped** (`user_id`, `ondelete="CASCADE"` — only
triggered by deleting the `User` row, which we won't do). These must be
cleared explicitly by `user_id` in the reset script.

### 1.3 Authentication

Session-cookie based (Flask's signed client-side cookie; no JWT anywhere in
the codebase).

- `src/middleware/login_required.py`: reads `session.get("user_id")`, 401s via
  `api_response` if missing, otherwise injects `kwargs["user_id"]` — every
  protected view must accept `user_id: int`.
- `src/routes/auth_routes.py`: `POST /register`, `POST /login` (rate-limited
  20/min), `POST /logout`, `GET /check`. Login/register set
  `session["user_id"] = user["id"]`; logout does `session.clear()`.
- `src/services/auth_service.py`: `get_user(user_id)`, `register_user(...)`,
  `login_user(email, password)` (bcrypt check, raises `InvalidCredentialsError`).

### 1.4 API routes & response conventions

Blueprints registered in `src/__init__.py`'s `register_blueprints()`. Every
response goes through `api_response(success, data, message, error,
status_code)` (`src/utils/format_response.py`), which camel-cases keys.
Custom exceptions subclass `AppError` (`src/exceptions.py`) and are caught
centrally by a Flask `errorhandler`.

### 1.5 Frontend routing & auth state

- `src/App.tsx`: `RequireAuth`/`RequireGuest` guards wrap routes; `isAuth` is
  derived from Redux `authSlice` (`userId: number | null`,
  `isAuthenticated: boolean` — no `isDemo` field today) hydrated via
  `useCheckUserQuery()` on mount.
- `src/pages/Login.tsx` + `src/features/auth/services/authApiSlice.ts`: login
  flow is `useLoginUserMutation()` → `.unwrap()` → `dispatch(setCredentials(id))`
  → `navigate(from, { replace: true })`. `apiSlice.ts` uses
  `fetchBaseQuery({ credentials: "include" })` — cookie is the only session
  mechanism, nothing is stored client-side beyond Redux's in-memory `userId`.
- No landing page exists inside this frontend app (only `/about`, `/login`,
  `/register`, `/privacy`, `/terms` are public). Marketing is a separate
  Next.js project (`marketing/app/page.tsx`) that deep-links to
  `app.triptrack.uk/login`, `/register`, `/addtrip`.
- `src/pages/Settings.tsx` only has theme/dark-mode toggles — there is no
  email/password-change or account-deletion endpoint anywhere in the
  codebase, so there's no "visitor hijacks the shared demo account's
  credentials" surface to guard against.

### 1.6 External resources

No file/S3 storage anywhere. External side effects: Google Maps geocoding and
AI calls (Gemini/Groq, `src/services/ai_services.py`) — a seed script must
avoid both (hardcode content) to not burn quota and stay deterministic; and
Web Push (`src/services/notification_service.py`), covered by clearing
`NotificationSubscription` rows in the reset script.

### 1.7 Migrations

Flask-Migrate, real config at `event-planner-app-backend/migrations/alembic.ini`
(`render_as_batch=True`). Revision graph (traced via `revision`/`down_revision`
across all files) has exactly one head: **`5b85d7a702a4`**
(`added_anon_trips.py`). That file is the template for adding a boolean
column — add nullable → backfill via `op.execute` → alter to NOT NULL, all
inside `op.batch_alter_table(...)`:

```python
def upgrade():
    with op.batch_alter_table("itineraries", schema=None) as batch_op:
        batch_op.add_column(sa.Column("is_anonymous", sa.Boolean(), nullable=True))
    op.execute("UPDATE itineraries SET is_anonymous = 0 WHERE is_anonymous IS NULL")
    with op.batch_alter_table("itineraries", schema=None) as batch_op:
        batch_op.alter_column("is_anonymous", existing_type=sa.Boolean(), nullable=False)
```

### 1.8 Existing script/factory patterns to reuse

- `event-planner-app-backend/scripts/backfill_trip_timezones.py` — the
  standalone-script template: `sys.path.insert(...)`, `from src import
  create_app`, `with app.app_context(): ...`, `logging`, counters, `if
  __name__ == "__main__":`.
- `event-planner-app-backend/tests/factories.py` — `factory_boy` factories for
  `User`, `Itinerary`, `ItineraryUser`, `Event`, etc., including a pre-hashed
  shared `TEST_PASSWORD_HASH` pattern worth mirroring for the demo password.

---

## 2. Proposed Approach

1. Add `is_demo: bool` (default `False`, not null) to `User`.
2. Seed **one** shared, well-known demo `User` row (the task specifies "find
   or create *the* demo user" — singular), identified by a fixed email.
3. A new idempotent script finds-or-creates that user, deletes only the
   `Itinerary` rows it created (cascades handle the rest) plus its own
   `Notification`/`NotificationSubscription` rows, then recreates one
   hardcoded sample trip.
4. A new `POST /api/auth/demo-login` route logs the caller in as that user by
   setting `session["user_id"]`, reusing the exact same session mechanism as
   `/login` — with **no client-supplied parameter** selecting the target
   account, so it cannot be abused to impersonate anyone else.
5. A "Try the demo" button on the frontend calls that endpoint and then
   follows the identical post-login flow every other login already uses
   (`setCredentials` + `navigate("/")`) — no new frontend auth pattern.
6. Editing/deleting trip data in demo mode requires **zero** frontend or
   route changes — it's the same trip CRUD every authenticated user already
   has. Nothing is restricted.

This intentionally accepts a **single shared account with no per-visitor
isolation** as the simplest solution that satisfies the stated requirements;
see Risks (§8) for the consequences and mitigation.

---

## 3. Files to Change or Create

### Backend
- `src/models/user_model.py` — add `is_demo` column.
- `migrations/versions/<new>_added_is_demo_to_users.py` — new migration,
  `down_revision = "5b85d7a702a4"`.
- `src/exceptions.py` — add `DemoUnavailableError` (404).
- `src/services/auth_service.py` — add `get_demo_user()`; add `is_demo` to
  the dicts returned by `get_user`, `register_user`, `login_user`.
- `src/routes/auth_routes.py` — add `POST /demo-login`; add `is_demo` to the
  `check_auth` response payload.
- `event-planner-app-backend/scripts/reset_demo_data.py` — **new file**, the
  seed/reset script.
- (Optional, operational) a cron entry or scheduled task invoking
  `reset_demo_data.py` periodically — see §8.

### Frontend
- `src/features/auth/services/authApiSlice.ts` — add `demoLogin` mutation.
- `src/features/auth/services/authSlice.ts` — add `isDemo: boolean` to
  `AuthState`; `setCredentials` gains an optional `isDemo` arg (or a second
  action `setDemoCredentials`).
- `src/pages/Login.tsx` — add a "Try the demo" button/link.
- (Optional) `marketing/app/page.tsx` — add a "Try the demo" CTA linking to
  `${url}/login?demo=true` or a dedicated route.
- (Optional, nice-to-have) a small persistent "You're viewing a shared demo"
  banner, gated on `isDemo`, placed in `src/layout/Header.tsx` — not required
  by the task, flagged as a UX improvement.

No changes needed to: trip/event/accommodation/wishlist/packing-item routes,
services, or any related frontend feature code — demo users exercise the
exact same authenticated CRUD paths as real users.

---

## 4. Implementation Steps

1. **Model + migration**
   - Add to `User`:
     ```python
     is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
     ```
   - Run `flask db migrate -m "added_is_demo_to_users"`, then hand-verify it
     follows the add-nullable → backfill → not-null pattern (autogenerate
     may emit a simpler single-step add-column with `server_default`, which
     is also acceptable on MySQL — either form is fine as long as existing
     rows end up non-null `is_demo=0`).
   - `flask db upgrade` against a dev DB; confirm `git diff` only touches the
     new revision file and `user_model.py`.

2. **Exceptions**
   - Add:
     ```python
     class DemoUnavailableError(AppError):
         status_code = 404
         default_message = "Demo is temporarily unavailable. Please try again shortly."
     ```

3. **Auth service**
   - `get_demo_user()`:
     ```python
     def get_demo_user():
         stmt = select(User).where(User.is_demo.is_(True))
         return db.session.execute(stmt).scalar_one_or_none()
     ```
   - Add `"is_demo": user.is_demo` to the dicts built in `register_user`,
     `login_user`; add it to the `data={...}` dict built inline in
     `check_auth` (`auth_routes.py`).

4. **Demo login route** (`auth_routes.py`)
   ```python
   @auth_bp.route("/demo-login", methods=["POST"])
   @limiter.limit("20 per minute")
   def demo_login_route():
       user = get_demo_user()
       if not user:
           raise DemoUnavailableError()
       session["user_id"] = user.id
       return api_response(
           data={"id": user.id, "email": user.email, "username": user.username, "is_demo": True},
           message="Logged in to the demo account",
           success=True,
           status_code=200,
       )
   ```
   The route takes no JSON body and reads no request-supplied identifier —
   this is the structural guarantee that it can only ever authenticate the
   caller as the one `is_demo=True` row.

5. **Seed/reset script** — `event-planner-app-backend/scripts/reset_demo_data.py`
   ```python
   import logging
   import sys
   from datetime import date, datetime, timedelta, timezone
   from pathlib import Path

   sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

   from src import create_app
   from src.extensions import bcrypt, db
   from src.models import (
       Accommodation, Event, Itinerary, ItineraryUser, Notification,
       NotificationSubscription, PackingItem, User, UserRole, Wishlist, WishlistItem, WishlistItemVote,
   )

   logging.basicConfig(level=logging.INFO)
   logger = logging.getLogger(__name__)

   DEMO_EMAIL = "demo@triptrack.uk"
   DEMO_USERNAME = "Demo Explorer"
   DEMO_PASSWORD = "demo-only-account"  # not secret; account is intentionally public


   def find_or_create_demo_user() -> User:
       user = db.session.execute(
           db.select(User).where(User.email == DEMO_EMAIL)
       ).scalar_one_or_none()
       if user is None:
           user = User(
               username=DEMO_USERNAME,
               email=DEMO_EMAIL,
               password=bcrypt.generate_password_hash(DEMO_PASSWORD).decode("utf-8"),
               is_demo=True,
           )
           db.session.add(user)
           db.session.flush()
           logger.info("Created demo user id=%s", user.id)
       elif not user.is_demo:
           user.is_demo = True
           logger.info("Flagged existing user id=%s as is_demo", user.id)
       return user


   def delete_demo_trips(demo_user: User) -> None:
       itineraries = db.session.execute(
           db.select(Itinerary).where(Itinerary.created_by_id == demo_user.id)
       ).scalars().all()
       for itinerary in itineraries:
           db.session.delete(itinerary)  # cascades events/accommodations/wishlists/invites/
                                          # itinerary_users/packing_items for THIS itinerary only
       logger.info("Deleted %d demo-owned itinerary(ies)", len(itineraries))

       db.session.execute(db.delete(Notification).where(Notification.user_id == demo_user.id))
       db.session.execute(db.delete(NotificationSubscription).where(NotificationSubscription.user_id == demo_user.id))


   def create_sample_trip(demo_user: User) -> Itinerary:
       today = date.today()
       start = today + timedelta(days=14)
       end = start + timedelta(days=5)

       itinerary = Itinerary(
           name="Sample Trip to Lisbon",
           destination="Lisbon, Portugal",
           latitude=38.7223,
           longitude=-9.1393,
           description="A sample itinerary you can freely edit — nothing here is real.",
           timezone="Europe/Lisbon",
           start_date=start,
           end_date=end,
           created_by_id=demo_user.id,
           updated_by_id=demo_user.id,
       )
       db.session.add(itinerary)
       db.session.flush()

       db.session.add(ItineraryUser(
           itinerary_id=itinerary.id, user_id=demo_user.id,
           role=UserRole.ADMIN.value,
           created_by_id=demo_user.id, updated_by_id=demo_user.id,
       ))

       sample_events = [
           ("Arrive & check in", "Belem, Lisbon", 38.6970, -9.2162, "travel", 0, 9, 11),
           ("Explore Alfama district", "Alfama, Lisbon", 38.7122, -9.1309, "sightseeing", 0, 14, 17),
           ("Day trip to Sintra", "Sintra, Portugal", 38.7979, -9.3903, "sightseeing", 1, 9, 18),
           ("Fado dinner show", "Bairro Alto, Lisbon", 38.7139, -9.1459, "food", 2, 19, 22),
       ]
       for name, address, lat, lng, category, day_offset, start_h, end_h in sample_events:
           day = start + timedelta(days=day_offset)
           db.session.add(Event(
               itinerary_id=itinerary.id, name=name, address=address,
               latitude=lat, longitude=lng, category=category,
               start_at=datetime(day.year, day.month, day.day, start_h, tzinfo=timezone.utc),
               end_at=datetime(day.year, day.month, day.day, end_h, tzinfo=timezone.utc),
               created_by_id=demo_user.id, updated_by_id=demo_user.id,
           ))

       db.session.add(Accommodation(
           itinerary_id=itinerary.id, name="Lisbon Riverside Hotel",
           address="Avenida Infante Dom Henrique, Lisbon", latitude=38.7089, longitude=-9.1366,
           description="A comfortable 4-star hotel by the river.",
           start_date=start, end_date=end,
           created_by_id=demo_user.id, updated_by_id=demo_user.id,
       ))

       wishlist = Wishlist(
           itinerary_id=itinerary.id, name="Restaurants to try",
           created_by_id=demo_user.id, updated_by_id=demo_user.id,
       )
       db.session.add(wishlist)
       db.session.flush()

       item1 = WishlistItem(
           wishlist_id=wishlist.id, name="Time Out Market",
           address="Avenida 24 de Julho 50, Lisbon",
           description="Food hall with stalls from the city's best chefs.",
           created_by_id=demo_user.id, updated_by_id=demo_user.id,
       )
       item2 = WishlistItem(
           wishlist_id=wishlist.id, name="Pink Street", address="Rua Nova do Carvalho, Lisbon",
           description="Lively nightlife strip.",
           created_by_id=demo_user.id, updated_by_id=demo_user.id,
       )
       db.session.add_all([item1, item2])
       db.session.flush()
       db.session.add(WishlistItemVote(
           wishlist_item_id=item1.id, user_id=demo_user.id, is_thumbs_up=True,
           created_by_id=demo_user.id, updated_by_id=demo_user.id,
       ))

       packing_items = [
           ("Passport", "documents", True),
           ("Phone charger", "electronics", True),
           ("Sunscreen", "toiletries", False),
           ("Walking shoes", "clothing", False),
       ]
       for name, category, checked in packing_items:
           db.session.add(PackingItem(
               itinerary_id=itinerary.id, owner_id=demo_user.id,
               name=name, category=category, is_checked=checked,
               checked_by_id=demo_user.id if checked else None,
               created_by_id=demo_user.id, updated_by_id=demo_user.id,
           ))

       return itinerary


   def main() -> None:
       app = create_app()
       with app.app_context():
           demo_user = find_or_create_demo_user()
           delete_demo_trips(demo_user)
           create_sample_trip(demo_user)
           db.session.commit()
           logger.info("Demo data reset complete for user id=%s", demo_user.id)


   if __name__ == "__main__":
       main()
   ```
   Notes:
   - Everything happens in one session/transaction; `db.session.commit()` is
     called once at the end so a failure midway rolls back cleanly and
     leaves prior state intact (still idempotent — a retry restarts from
     the same find-or-create).
   - Re-running produces a semantically identical trip every time (fresh
     auto-increment ids are fine — the frontend always discovers it by
     navigating to `/` as the demo user, never by a hardcoded trip id).
   - Confirm the exact import names in `src/models/__init__.py` before
     implementing — the research found that file exports 14 names; use
     whatever that module actually re-exports rather than reaching into
     individual model files.

6. **Frontend auth slice & API**
   ```ts
   // authApiSlice.ts
   demoLogin: builder.mutation<AuthResponse, void>({
     query: () => ({ url: "/auth/demo-login", method: "POST" }),
     invalidatesTags: tagTypes,
   }),
   ```
   ```ts
   // authSlice.ts
   interface AuthState { userId: number | null; isAuthenticated: boolean; isDemo: boolean; }
   setCredentials: (state, action: PayloadAction<{ id: number; isDemo?: boolean }>) => {
     state.userId = action.payload.id;
     state.isAuthenticated = true;
     state.isDemo = !!action.payload.isDemo;
   },
   ```
   (Existing call sites passing a bare number to `setCredentials` need updating
   to `setCredentials({ id })` — small, mechanical change at the 2–3 call
   sites found in `Login.tsx`, `Register.tsx`/equivalent, and `App.tsx`.)

7. **"Try the demo" entry point** (`Login.tsx`)
   ```tsx
   const [demoLogin, demoResult] = useDemoLoginMutation();
   ...
   const onTryDemo = async () => {
     try {
       const result = await demoLogin().unwrap();
       dispatch(setCredentials({ id: result.data.id, isDemo: true }));
       posthog?.capture("user_logged_in", { signin_method: "demo" });
       toast.success("Welcome! You're exploring a shared demo trip.");
       navigate("/");
     } catch {
       toast.error("Couldn't start the demo. Please try again.");
     }
   };
   ```
   Placed as a secondary button under the existing login form, following the
   same error-toast convention already used in `Login.tsx`. No `StateGate`
   needed here since it's a single button action, not a page-level fetch.

8. **(Optional) Marketing CTA** — add a "Try the demo" link in
   `marketing/app/page.tsx` pointing at `${url}/login?demo=true` or a plain
   `${url}/login` with the button already visible; a `?demo=true` query param
   could auto-trigger `onTryDemo()` on page load for a one-click flow, read
   via `useSearchParams` in `Login.tsx`.

---

## 5. Essential Tests

**Backend**
- Migration: `flask db upgrade` then `flask db downgrade` round-trips cleanly
  on a scratch DB; existing rows get `is_demo=0/false`.
- `reset_demo_data.py`:
  - Running it twice in a row leaves exactly one `Itinerary` owned by the
    demo user (not two), with the same fixed set of child-row counts
    (events, accommodation, wishlist items, packing items).
  - Create a second, unrelated `User` with their own `Itinerary` (and have
    the demo user join it as a viewer, cast a wishlist vote on one of its
    items, and own a packing item there) *before* running the script; assert
    none of that other user's rows are deleted or altered, and the demo
    user's membership/vote/packing-item rows on that *other* itinerary are
    also left untouched (only itineraries the demo user *created* are wiped).
- `POST /api/auth/demo-login`:
  - With no demo user seeded → 404 `DemoUnavailableError`.
  - With a demo user seeded → 200, session cookie set, `GET /api/auth/check`
    afterwards returns that user's id and `is_demo: true`.
  - Posting an arbitrary JSON body (e.g. `{"user_id": <other id>}`) has no
    effect on which account gets logged in — asserts the route ignores all
    request input.
  - Hitting it 21 times inside a minute gets rate-limited the same way
    `/login` does.
- Regression: an existing authenticated route (e.g. create/update/delete an
  `Event`) works identically when `user_id` is the demo user's id — confirms
  no behavior in `login_required` or elsewhere special-cases `is_demo`.

**Frontend**
- `authSlice` reducer test: `setCredentials({ id, isDemo: true })` sets
  `isDemo: true`; without it, defaults to `false`.
- Component test on `Login.tsx`: clicking "Try the demo" calls the mutation,
  dispatches credentials, and navigates to `/`.
- E2E (Playwright, matches existing `e2e/` setup): from a logged-out state,
  click "Try the demo" → land on `/` → see the seeded "Sample Trip to
  Lisbon" → edit an event's name → delete a packing item → both succeed with
  success toasts (proving full CRUD access, not just read).

---

## 6. Risks & Open Questions

1. **Shared-account concurrency (primary risk).** Every visitor who clicks
   "Try the demo" becomes the *same* `is_demo=True` user server-side; each
   gets their own session cookie, but all cookies point at one underlying
   row/trip. Concurrent visitors can see, overwrite, or delete each other's
   edits in real time, and there's no way to attribute who did what. This is
   the deliberate trade-off of the task's "find or create *the* demo user"
   (singular) wording and the "prefer the simplest solution" instruction.
   Mitigation is operational, not architectural: schedule
   `reset_demo_data.py` to run periodically (e.g. every 15–30 minutes) via
   cron or a scheduled task, reusing the existing `run_reminders.py`
   deployment pattern. **Open question:** what interval, and should it run
   on a fixed clock or be triggerable on-demand (e.g. an internal-only admin
   endpoint)? Not decided here — pick based on expected demo traffic.
2. **Invite-by-email side effect.** A demo visitor could use the real
   "invite a collaborator" flow to invite a real person's email address into
   the demo trip, which (per `invite_service.py`) fires a live push/email
   notification to that person if they're an existing user. This is a minor
   residual risk inherited from giving the demo user unrestricted access, as
   the task requires. Not fixed in v1; a future guard could check
   `inviter.is_demo` in `invite_service.create_invite_notification` and skip
   the notification (or skip real-user matching entirely for demo-sent
   invites) without touching anything else.
3. **Demo password is not a secret.** `DEMO_PASSWORD` is intentionally a
   known constant so the account can also be reached through the normal
   `/login` form if desired — this is safe *only* because the account's data
   is meant to be public and disposable. Confirm this is acceptable before
   implementing (alternative: omit password-based login to the demo account
   entirely and route only through `/demo-login`, which is equally simple).
4. **Migration autogenerate shape.** `flask db migrate` may produce a single
   `add_column(..., server_default=sa.false())` step instead of the
   three-step add/backfill/not-null pattern used by `5b85d7a702a4`. Either is
   correct for MySQL; verify whichever is generated actually leaves the
   column `NOT NULL` with no stray NULLs on existing rows before merging.
5. **`ItineraryUser.role` typing.** `role` is stored as a plain SQL `Enum`
   with string values (`"admin"/"editor"/"viewer"`) rather than the Python
   `UserRole` enum member directly in some call sites (seen in existing
   service code using `UserRole.ADMIN.value`) — confirm the same convention
   when the seed script constructs `ItineraryUser`.
6. **Scope boundary already satisfied, flagged for clarity:** no changes are
   proposed to `login_required`, `itinerary_access_required`, or any
   trip/event/wishlist/packing-item route — demo users are ordinary
   authenticated users from the rest of the app's point of view, which is
   what makes "existing functionality including editing and deleting demo
   data" work for free.
