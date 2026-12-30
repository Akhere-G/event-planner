# Accommodation Feature Plan

This document outlines the work required to add an **Accommodation** feature to the event planner app. It covers the backend data model and CRUD API, plus the new frontend feature folder and UI flow for adding, updating, listing, and deleting accommodations.

---

## 1. Scope

### In scope

- Add a new `Accommodation` database model on the backend.
- Expose a full CRUD backend API for accommodations.
- Associate each accommodation with exactly one itinerary.
- Allow each itinerary to have multiple accommodations.
- Create a new frontend feature folder for accommodations.
- Add an accommodation subpage that supports:
  - create form
  - accommodation list
  - update modal
  - delete modal

### Out of scope

- Editing unrelated trip or itinerary flows.
- Changes to existing wishlist, events, calendar, or AI features.
- Search/autocomplete or map pinning unless explicitly required later.
- Reworking the app-wide navigation unless the accommodation page needs a new route.

---

## 2. Backend Plan

### 2.1 Database model

Add a new model, likely `Accommodation`, under the backend models folder.

Recommended fields:

- `id`
- `name`
- `address`
- `longitude`
- `latitude`
- `description`
- `itinerary_id`
- `start_date`
- `end_date`
- audit fields from `AuditMixin`

Relationship rules:

- An itinerary has many accommodations.
- An accommodation belongs to one itinerary.
- Deleting an itinerary should cascade to its accommodations if that matches the existing data model pattern.

### 2.2 Backend files to add

- `src/models/accommodation_model.py`
- `src/schemas/accommodation_schema.py`
- `src/services/accommodation_service.py`
- `src/routes/accommodation_routes.py`

### 2.3 Backend behavior

Implement standard CRUD operations:

1. Create accommodation.
2. List accommodations for an itinerary.
3. Fetch one accommodation.
4. Update accommodation.
5. Delete accommodation.

Suggested route shape:

- `GET /itineraries/<int:itinerary_id>/accommodations`
- `POST /itineraries/<int:itinerary_id>/accommodations`
- `GET /itineraries/<int:itinerary_id>/accommodations/<int:accommodation_id>`
- `PATCH /itineraries/<int:itinerary_id>/accommodations/<int:accommodation_id>`
- `DELETE /itineraries/<int:itinerary_id>/accommodations/<int:accommodation_id>`

Backend requirements to follow:

- Use `@login_required` on protected routes.
- Use Marshmallow validation for create/update payloads.
- Return responses through `api_response(...)`.
- Apply authorization checks before modifying itinerary resources.
- Add an Alembic migration for the new table.
- Register the new blueprint alongside the existing route modules.

### 2.4 Data questions for the backend

- Confirm whether `location` is a distinct field from `address`. There is no location field. It is latitude, longitude and address that define the location
- Confirm whether `latitude` should be required or optional. Latitude, longitude and address are required.
- Confirm whether `start_date` and `end_date` are inclusive and whether same-day accommodations are allowed. It is allowed, but end_date cannot be before start_date
- Confirm whether delete/update permissions should follow itinerary editor/admin rules or a stricter admin-only rule. Editors and admins can edit/delete accommodations

---

## 3. Frontend Plan

### 3.1 Feature folder

Create a new feature folder:

- `src/features/accommodations/apiSlice.ts`
- `src/features/accommodations/components/`
- `src/features/accommodations/types.ts`
- `src/features/accommodations/utils.ts`

### 3.2 API slice

Add an RTK Query slice for accommodation CRUD.

Expected endpoints:

- list accommodations by itinerary
- create accommodation
- update accommodation
- delete accommodation

The slice should follow the existing feature pattern:

- use semantic query/mutation names
- invalidate the accommodation list after create/update/delete
- keep `credentials: "include"` inherited from the shared API slice

### 3.3 UI structure

The accommodation subpage should provide:

- a form for adding an accommodation
- a list of accommodation cards
- an update button on each card that opens an update modal
- a delete button on each card that opens a delete modal

Suggested component split:

- `AccommodationPage` or `AccommodationPanel`
- `AccommodationForm`
- `AccommodationCard`
- `UpdateAccommodationModal`
- `DeleteAccommodationModal`

### 3.4 Frontend behavior

- The add form should create a new accommodation for the current itinerary.
- The list should refresh automatically after mutations via RTK Query invalidation.
- Update and delete actions should be mediated by modals, not inline destructive controls.
- The feature should use shared component classes and semantic theme colours.

### 3.5 UI questions for the frontend

- Where should the accommodation subpage live in the current app flow? In the tripdetails page. Users can toggle between activities, tips and accommdation subpages. 
- Should the list be sorted by `start_date`, `end_date`, or creation order? start_date
- Should the accommodation card show all fields by default or collapse long descriptions? collapse long descriptions
- Should the add/update forms use the shared `LocationInput` component or plain text fields? use shared LocationInput

---

## 4. Implementation Steps

1. Add the backend `Accommodation` model and wire up the itinerary relationship.
2. Create the Marshmallow schema and service layer for CRUD operations.
3. Add the accommodation routes and register the blueprint.
4. Create and run the database migration.
5. Add the frontend accommodations feature folder.
6. Implement the RTK Query slice for accommodation CRUD.
7. Build the accommodation subpage components: form, cards, update modal, delete modal.
8. Wire the page into the existing trip/itinerary UI entry point.
9. Run lint and TypeScript validation, then test the create/update/delete flow manually.

---

## 5. Acceptance Criteria

- The backend stores accommodations in a dedicated table.
- An itinerary can have multiple accommodations.
- Each accommodation belongs to exactly one itinerary.
- Create, read, update, and delete operations work through the new backend API.
- The frontend has a dedicated accommodations feature folder.
- Users can add accommodations from a form.
- Existing accommodations are shown as cards.
- Each card can be updated via a modal.
- Each card can be deleted via a modal.
- Validation, auth, and response formatting follow the project’s existing backend rules.

---

## 6. Questions

Please confirm these before implementation:

1. Is `location` meant to be a separate field from `address`, or should one of them be removed? There is o location field. Accomdation has a latitude, longitude and an address fields that define the location collectively
2. Should accommodations be editable by itinerary editors, or only admins? editors and admins cna edit accommodations
3. Should `latitude` be required or optional? required
4. Should the accommodation UI live inside trip details, a separate route, or somewhere else? Inside trip details as a subpage
5. Should accommodations allow same-day stays where `start_date` and `end_date` are equal? yes
6. Should the list default to sorting by `start_date`? yes
