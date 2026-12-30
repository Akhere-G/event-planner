# Engineering Specification: Accommodation Feature

This specification translates [_plans/accommodation_feature.md](../_plans/accommodation_feature.md) into implementation-ready backend and frontend work for the new **Accommodation** feature.

## Resolved Product Decisions

| Question | Decision |
| --- | --- |
| `location` field | No separate `location` field. `address`, `latitude`, and `longitude` together define the accommodation location. |
| Required geo fields | `address`, `latitude`, and `longitude` are required. |
| Date range rule | Same-day stays are allowed. `end_date` must not be before `start_date`. |
| Edit/delete permissions | Itinerary **editors** and **admins** can edit/delete accommodations. |
| UI location | Accommodation lives inside the **Trip Details** page as a subpage. |
| Default sort | Sort accommodations by `start_date`. |
| Card description handling | Collapse long descriptions rather than showing them fully by default. |
| Location input | Use the shared `LocationInput` component in the accommodation forms. |

## 1. Scope

### In scope

- Add a new `Accommodation` SQLAlchemy model.
- Add Marshmallow schemas for create, update, and response payloads.
- Add service-layer CRUD functions for accommodations.
- Add authenticated REST routes for accommodation CRUD.
- Add a database migration for the new table.
- Add a frontend accommodations feature folder with:
  - RTK Query API slice
  - typed models
  - feature utilities
  - UI components for list, form, update modal, and delete modal
- Embed accommodations inside the Trip Details page as a subpage.

### Out of scope

- Changing the existing itinerary, wishlist, AI, or calendar business logic.
- Adding accommodation maps, search, or itinerary promotion flows.
- Reworking app-wide navigation outside the Trip Details subpage entry point.
- Introducing new shared UI primitives unless a current one already exists.

## 2. Backend Specification

### 2.1 Database model

Create a new model under the backend models directory, likely `Accommodation`.

Required fields:

- `id`
- `name`
- `address`
- `latitude`
- `longitude`
- `description`
- `itinerary_id`
- `start_date`
- `end_date`
- audit fields from `AuditMixin`

Relationship rules:

- One itinerary can have many accommodations.
- Each accommodation belongs to exactly one itinerary.
- Deleting an itinerary should cascade to accommodations if that matches the project’s current parent/child model pattern.

### 2.2 Backend files to add

- `event-planner-app-backend/src/models/accommodation_model.py`
- `event-planner-app-backend/src/schemas/accommodation_schema.py`
- `event-planner-app-backend/src/services/accommodation_service.py`
- `event-planner-app-backend/src/routes/accommodation_routes.py`

### 2.3 Validation rules

Use Marshmallow validation for create and update requests.

Required request validations:

- `name` must be present.
- `address` must be present.
- `latitude` must be present.
- `longitude` must be present.
- `start_date` must be present.
- `end_date` must be present.
- `end_date` cannot be earlier than `start_date`.

Optional field:

- `description`

### 2.4 Authorization rules

- All protected routes must use `@login_required`.
- Creation, update, and delete operations must verify itinerary membership and permissions before mutating data.
- Editors and admins are allowed to edit and delete accommodations.
- Read routes should still require authenticated access if they are under the protected itinerary scope.

### 2.5 REST API contract

Use an itinerary-scoped route structure.

Suggested endpoints:

- `GET /itineraries/<int:itinerary_id>/accommodations`
- `POST /itineraries/<int:itinerary_id>/accommodations`
- `GET /itineraries/<int:itinerary_id>/accommodations/<int:accommodation_id>`
- `PATCH /itineraries/<int:itinerary_id>/accommodations/<int:accommodation_id>`
- `DELETE /itineraries/<int:itinerary_id>/accommodations/<int:accommodation_id>`

Expected behaviors:

1. List accommodations for a trip, sorted by `start_date`.
2. Create a new accommodation under the current itinerary.
3. Return one accommodation by id.
4. Update an accommodation with partial payload support.
5. Delete an accommodation and return the deleted id.

### 2.6 Response format

All responses should use `api_response(...)`.

Suggested shape for list responses:

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "Hotel Indigo",
      "address": "12 Main Street, London",
      "latitude": 51.5,
      "longitude": -0.12,
      "description": "Central stay with breakfast included",
      "startDate": "2026-07-12",
      "endDate": "2026-07-15"
    }
  ]
}
```

## 3. Frontend Specification

### 3.1 Feature folder

Create a new accommodations feature folder:

- `event-planner-app-frontend/src/features/accommodations/apiSlice.ts`
- `event-planner-app-frontend/src/features/accommodations/components/`
- `event-planner-app-frontend/src/features/accommodations/types.ts`
- `event-planner-app-frontend/src/features/accommodations/utils.ts`

### 3.2 RTK Query API slice

Add an accommodations RTK Query slice using the shared `apiSlice`.

Required endpoints:

- list accommodations by itinerary
- create accommodation
- update accommodation
- delete accommodation

The slice should:

- preserve `credentials: "include"` through the shared API slice
- invalidate accommodation list tags after mutations
- follow the existing naming and typing conventions used by the wishlist and trip slices

### 3.3 UI entry point

Embed accommodations inside the Trip Details page as a subpage.

Trip Details should expose three top-level views:

- Activities
- Tips
- Accommodation

The Accommodation view should render the new accommodations feature components without changing the existing Tips or Activities behavior.

### 3.4 Accommodation page layout

The accommodation subpage should contain:

- an add accommodation form at the top
- a sorted list of accommodation cards below it
- an update button on each card
- a delete button on each card

Suggested component split:

- `AccommodationPage`
- `AccommodationForm`
- `AccommodationCard`
- `UpdateAccommodationModal`
- `DeleteAccommodationModal`

### 3.5 Form behavior

The add and update forms should:

- use the shared `LocationInput` component
- collect name, address, latitude, longitude, description, start date, and end date
- validate required fields before submission
- support partial updates where appropriate

### 3.6 Card behavior

Accommodation cards should:

- show the core stay details at a glance
- collapse long descriptions by default
- expose an update action that opens the update modal
- expose a delete action that opens the delete modal

## 4. Trip Details Integration

Update `TripDetails.tsx` to include the accommodation subpage alongside the existing trip detail content.

Recommended structure:

```text
TripDetails
|- TripSummary
|- Top-level tabs
   |- Activities
   |- Tips
   `- Accommodation
```

Implementation notes:

- Keep `TripInsights` unchanged for the Tips view.
- Keep `TripActivities` unchanged for the Activities view.
- Add a new Accommodation subpage component instead of mixing accommodation controls into the existing Activities UI.
- Default tab selection should follow the current trip details behavior decision already agreed for the page, if one exists; otherwise use the current project’s established pattern.

## 5. Implementation Steps

1. Add the `Accommodation` backend model and relationship to `Itinerary`.
2. Add the Marshmallow schema with validation for required fields and date ordering.
3. Add the accommodation service layer with create, read, update, and delete functions.
4. Add the accommodation routes and register the new blueprint.
5. Create the database migration for the new table.
6. Add the frontend accommodations feature folder and types.
7. Implement the accommodation RTK Query API slice.
8. Build the accommodation page components for form, list, update modal, and delete modal.
9. Wire the accommodation subpage into `TripDetails.tsx`.
10. Run lint and type-check/build validation, then verify create/update/delete behavior manually.

## 6. Acceptance Criteria

- The backend stores accommodations in their own table.
- Each accommodation belongs to exactly one itinerary.
- An itinerary can have multiple accommodations.
- Accommodation CRUD endpoints work under the itinerary route namespace.
- Only itinerary editors and admins can mutate accommodations.
- The frontend has a dedicated accommodations feature folder.
- Users can add accommodations through a form that uses `LocationInput`.
- Accommodation cards render in sorted order by `start_date`.
- Each card supports update and delete actions via modals.
- Long descriptions are collapsed by default.
- The Trip Details page exposes Accommodation as a subpage.
- Validation, auth, and response formatting follow the project’s existing backend rules.

## 7. Open Questions

1. Should the Accommodation subpage be a sibling of the current Activities and Tips views in the same tab row, or should it be accessible from inside one of those views? a sibling
2. Should the Accommodation page load independently, or should it reuse the current trip payload if accommodations are included in the itinerary response? load independently
3. Do you want the accommodation cards to include a map preview later, or should the first version remain text-only? text only for now
