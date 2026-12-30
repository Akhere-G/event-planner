# TripTrack Audit: Security, Maintainability & Performance

This audit evaluates the codebase's current implementation state prior to the introduction of advanced monetization and premium features.

---

## 1. Security Audit

### Strengths

* **Secure Credentials Hashing:** User passwords are encrypted using `Bcrypt` before committing to the database.
* **SQL Injection Prevention:** Every query leverages parameterized queries built via SQLAlchemy's modern `select()` compiler rather than raw SQL concatenations.
* **Role-Based Access Control (RBAC):** Modifications to itineraries are successfully guarded by an `is_authorised` check validating that the caller is either an `ADMIN` or an `EDITOR`.

### Vulnerabilities & Recommendations

#### 1. Insecure Cookie Flags in Production

* **Current State:** The Flask configuration relies on standard session defaults. In production, session keys could be transmitted over unencrypted connections or leaked via cross-site requests.
* **Recommendation:** Update `ProductionConfig` inside `event-planner-app-backend/src/config/production_config.py` to enforce secure flags:

    ```python
    class ProductionConfig(Config):
        SESSION_COOKIE_SECURE = True
        SESSION_COOKIE_HTTPONLY = True
        SESSION_COOKIE_SAMESITE = 'Lax'
    ```

#### 2. CORS Environment Gaps

* **Recommendation:** Enforce a strict check preventing the `FRONTEND_URL` environment variable from falling back to `*` or wildcard domains when running in production mode.

---

## 2. Maintainability Audit

### Structural Duplication & Shadowing Bugs

#### 1. Duplicate `join_itinerary` Logic & Active Bug

* **Current State:** The function `join_itinerary` is defined in two separate services:
    1. `src/services/invite_service.py` (which is imported and actively used by blueprints).
    2. `src/services/itineraries_service.py` (which is dead code).
* **The Bug:** The version in `itineraries_service.py` contains a critical bug:

    ```python
    # src/services/itineraries_service.py (Line 233)
    stmt = select(User).where(User.id == id) # BUG: 'id' references the Python built-in id() function, not 'user_id'
    ```

* **Recommendation:** Delete the duplicate `join_itinerary` implementation inside `src/services/itineraries_service.py` to eliminate dead code and prevent future import errors.

#### 2. Inconsistent Route Path Slashing

* **Current State:** Endpoint routes are defined inconsistently:
  * `event_routes.py` updates: `@event_bp.route("<int:event_id>")` (No slash)
  * `event_routes.py` deletes: `@event_bp.route("/<int:event_id>")` (Has slash)
  * `itinerary_routes.py` gets/patches: `@itinerary_bp.route("<int:itinerary_id>")` (No slash)
* **Recommendation:** Standardize all routes to include a leading slash (e.g. `"/<int:event_id>"`) to maintain blueprint routing compatibility.

---

## 3. Performance Audit

### Strengths

* **N+1 Query Resolution:** Database queries make extensive use of `.options(selectinload(...))` and `contains_eager` to eagerly fetch itinerary relationships (events, users, invites) in a single database round-trip.
* **Code Splitting:** Frontend React router incorporates lazy loading (`lazy()`) for major views, reducing the initial JavaScript payload size.
* **RTK Query Caching:** Redux caching slices invalidate and refresh cache logs seamlessly using tags, minimizing repeat server queries.

### Recommendations

#### 1. Geocoding Cache Retention

* **Current State:** When generating event suggestions, the geocoder queries the Google Maps API (`gmaps.geocode`) and resolves lat/long coordinates, writing the validated objects to the database.
* **Recommendation:** Ensure that any future search features store resolved coordinates inside the event schema to avoid hitting Google's geocoding limits on repeat reviews.
