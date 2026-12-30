# Engineering Specification: Trip Details Tips and Activities Tabs

This specification translates [_plans/trip_details_activities_tabs.md](../_plans/trip_details_activities_tabs.md) into implementation-ready frontend requirements for the Trip Details interface.

## Resolved Product Decisions

| Question | Decision |
| --- | --- |
| Default top-level tab | **Activities** |
| Wishlist initial state | **Collapsed** |
| List/Calendar persistence | Persist in the URL search parameters |
| Collapsed accordion heading | **Wishlists** only; no count |
| Itinerary while Wishlist is expanded | Keep the selected List or Calendar view visible below it |

## 1. Scope

### In scope

- Replace the existing four Trip Details tabs with the top-level **Tips** and **Activities** tabs.
- Preserve `TripInsights` as the Tips experience with no internal behavior or styling changes.
- Add a `TripActivities` composition component.
- Put the existing `WishlistPanel` inside a collapsed-by-default accordion at the top of Activities.
- Add a List/Calendar toggle beneath the wishlist accordion.
- Persist the selected activity view in the query string.

### Out of scope

- Any backend, database, or API-slice changes.
- Changes to `TripInsights`, `WishlistPanel`, `DayList`, or `TripCalendar` behavior.
- Adding wishlist counts to the accordion header.
- Persisting the outer Tips/Activities selection in the URL.
- New packages or a new shared tabs component.

## 2. File Changes

| File | Change |
| --- | --- |
| `event-planner-app-frontend/src/features/trips/components/TripDetails.tsx` | Reduce top-level navigation to Tips and Activities; default to Activities; mount `TripActivities` for the latter. |
| `event-planner-app-frontend/src/features/trips/components/TripActivities.tsx` | New component that composes the wishlist accordion and persisted List/Calendar view toggle. |

The following existing components are reused unchanged:

| Component | Source | Responsibility within new layout |
| --- | --- | --- |
| `TripInsights` | `src/features/ai/components/TripInsights.tsx` | Tips content |
| `WishlistPanel` | `src/features/wishlist/components/WishlistPanel.tsx` | Accordion body |
| `DayList` | `src/features/events/components/DayList.tsx` | List activity view |
| `TripCalendar` | `src/features/calendar/components/TripCalendar.tsx` | Calendar activity view |
| `Accordion` | `src/components/Accordion.tsx` | Wishlist expand/collapse behavior |

## 3. Component Contracts

### 3.1 `TripDetails`

`TripDetails` continues to receive the full `Trip` as spread props from `TripPage`.

```typescript
type TopLevelTab = "activities" | "tips";

export default function TripDetails(trip: Trip): React.JSX.Element
```

Requirements:

1. Initialise `activeTab` to `"activities"`.
2. Render exactly two top-level buttons in this order: **Activities**, then **Tips**.
3. Keep the existing segmented-button visual language, selected state, semantic theme classes, and keyboard-native `button` behavior.
4. Render `TripActivities` when `activeTab === "activities"`.
5. Render `<TripInsights trip={trip} />` when `activeTab === "tips"`.
6. Do not render the former independent Wishlist, List, or Calendar top-level tabs.

### 3.2 `TripActivities`

Create `event-planner-app-frontend/src/features/trips/components/TripActivities.tsx`.

```typescript
import type { Trip } from "../types";

type ActivityView = "list" | "calendar";

export default function TripActivities({
  trip,
}: {
  trip: Trip;
}): React.JSX.Element
```

The component owns only activity-view selection. It must not duplicate child component state, fetch wishlist data itself, or alter existing authorization logic.

### 3.3 Child Prop Mapping

```tsx
<WishlistPanel
  tripId={trip.id}
  role={trip.role}
  startDate={trip.startDate}
  endDate={trip.endDate}
  latitude={trip.latitude}
  longitude={trip.longitude}
/>

<DayList
  startDate={trip.startDate}
  endDate={trip.endDate}
  events={trip.events}
  role={trip.role}
/>

<TripCalendar trip={trip} />
```

## 4. URL State Contract

Use React Router’s `useSearchParams` in `TripActivities`.

| Parameter | Valid values | Default | Meaning |
| --- | --- | --- | --- |
| `activityView` | `list`, `calendar` | `list` | The selected itinerary presentation in Activities |

`activityView` is intentionally separate from the existing `view` parameter, which controls trip invitation/user modal behavior in `TripPage` and modal components.

### Reading the view

```typescript
const value = searchParams.get("activityView");
const activityView: ActivityView =
  value === "calendar" ? "calendar" : "list";
```

- A missing, invalid, or unsupported value resolves to `"list"`.
- The URL does not need to be normalised on initial render; it may retain an invalid value until the user chooses a view.

### Updating the view

When the user selects List or Calendar, update only `activityView` and preserve all unrelated search parameters, including `view`.

```typescript
function setActivityView(nextView: ActivityView) {
  setSearchParams((current) => {
    const next = new URLSearchParams(current);
    next.set("activityView", nextView);
    return next;
  });
}
```

Expected examples:

| User action | Resulting URL query |
| --- | --- |
| Open a trip without a parameter | No required URL mutation; List is rendered by default |
| Choose Calendar | `?activityView=calendar` |
| Choose List while a modal parameter exists | `?view=users&activityView=list` |
| Reload with `?activityView=calendar` | Calendar remains selected |

## 5. Render and Interaction Requirements

```text
TripDetails
|- TripSummary
|- Activities / Tips segmented control
`- Activities (default)
   |- Wishlists accordion (collapsed initially)
   |  `- WishlistPanel
   |- List / Calendar segmented control
   `- selected itinerary view
      |- DayList, or
      `- TripCalendar
```

### Wishlist accordion

- Use the shared `Accordion` component with `defaultIsOpen={false}`.
- Its title must display the text `Wishlists`.
- The header must retain the `Accordion` component’s existing `aria-expanded` behavior.
- The accordion remains independently expandable/collapsible while the selected itinerary view continues rendering below it.
- Do not conditionally hide the List/Calendar toggle or selected itinerary view when the accordion opens.

### Activity view toggle

- Provide two native `button` controls: **List** and **Calendar**.
- The selected button uses the project’s existing selected segmented-control treatment with semantic theme utilities.
- The inactive option remains visibly interactive using the existing shared button styles.
- Render only the selected `DayList` or `TripCalendar` component.
- Selecting a view must preserve the selected outer tab for the current component lifetime and update `activityView` as specified above.

### Tips tab

- Tips must render exactly `<TripInsights trip={trip} />`.
- No query, loading, error, empty state, or presentation code moves out of `TripInsights`.

## 6. Styling and Responsive Requirements

- Use semantic theme classes and shared button/card styles only; do not hard-code colours.
- Keep the established Trip Details spacing and vertical page scroll behavior.
- The wishlist accordion must fit the full content width on mobile and desktop.
- Validate the nested `TripCalendar` width (`md:w-[calc(50vw-3rem)]`) in the Activities layout. If it causes horizontal overflow or an inappropriate desktop width, adjust its containing layout or the calendar’s responsive width as a focused follow-up change without changing calendar interaction behavior.
- Preserve the child components’ existing role-based controls. `TripActivities` must not introduce role checks beyond the props it passes through.

## 7. Implementation Steps

1. Add `TripActivities.tsx` with imports for `Accordion`, `WishlistPanel`, `DayList`, `TripCalendar`, `useSearchParams`, and `Trip`.
2. Implement the `activityView` query parsing and preserving update helper.
3. Render the collapsed `Wishlists` accordion and pass through the existing `WishlistPanel` props.
4. Render the List/Calendar toggle and conditionally mount the selected existing view.
5. Update `TripDetails.tsx` imports, state union, tab definitions, and conditional content to use only Activities and Tips.
6. Remove the now-unused direct imports and conditions for `WishlistPanel`, `DayList`, and `TripCalendar` from `TripDetails.tsx`.
7. Run lint and TypeScript/build validation, then verify the required manual scenarios.

## 8. Acceptance Criteria

- The Trip Details page initially displays Activities.
- Top-level navigation contains only Activities and Tips.
- Tips remains functionally and visually equivalent to its current `TripInsights` rendering.
- Activities shows a collapsed Wishlists accordion above the itinerary view switcher.
- Opening or closing Wishlists never hides the selected itinerary view.
- List is selected when `activityView` is absent or invalid.
- Calendar is selected after choosing it and remains selected after a page reload using `?activityView=calendar`.
- Changing List/Calendar preserves other URL parameters such as `view=users`.
- Existing wishlist controls, list controls, calendar drag/drop, and role restrictions continue to be supplied by their current components.
- The layout is usable without horizontal overflow on mobile and desktop.
- `npm run lint` passes in `event-planner-app-frontend`.
