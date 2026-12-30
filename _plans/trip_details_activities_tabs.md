# Trip Details: Tips and Activities Tabs

## Goal

Restructure the trip details area so it has two top-level tabs:

- **Tips:** retain the existing `TripInsights` experience without changing its query, states, content, or styling.
- **Activities:** introduce a new trip-activities component that contains the wishlist and the itinerary views.

The activities tab will present the wishlist first in a collapsible accordion, followed by a view switcher for the existing list and calendar experiences.

## Current State

`TripDetails` currently renders four peer tabs: Tips, Wishlists, List, and Calendar. Each tab directly mounts one existing component:

| Current tab | Component | Intended destination |
| --- | --- | --- |
| Tips | `TripInsights` | Remains the Tips top-level tab, unchanged |
| Wishlists | `WishlistPanel` | Moves into the Activities tab accordion |
| List | `DayList` | Becomes an Activities view option |
| Calendar | `TripCalendar` | Becomes an Activities view option |

The project already provides a shared `Accordion` component used by day cards and other expandable panels. It accepts title/content render components and keeps its own open state, which is suitable for containing the existing `WishlistPanel` without changing wishlist data logic.

## Proposed Component Structure

```text
TripDetails
|- TripSummary
|- Top-level tabs
   |- Tips -> TripInsights (unchanged)
   `- Activities -> TripActivities (new)
      |- Accordion: WishlistPanel
      `- Activity view toggle
         |- List -> DayList
         `- Calendar -> TripCalendar
```

### New `TripActivities` Component

Create a component colocated with `TripDetails` at:

`event-planner-app-frontend/src/features/trips/components/TripActivities.tsx`

It will accept the full `Trip` object and pass the existing props through unchanged:

- `WishlistPanel`: `tripId`, `role`, trip dates, latitude, and longitude.
- `DayList`: trip dates, events, and role.
- `TripCalendar`: the full trip.

The component will own a local union state such as `"list" | "calendar"` for the activities view toggle. This keeps the list/calendar concern separate from the outer Tips/Activities navigation.

## UI and Interaction Plan

1. Simplify `TripDetails` to a `"tips" | "activities"` top-level tab state.
2. Keep the existing segmented-control styling and semantic theme classes, reducing it to the two requested tabs.
3. Render `TripInsights` only in the Tips tab. Do not modify `TripInsights.tsx`.
4. Render `TripActivities` in the Activities tab.
5. At the top of `TripActivities`, use the shared `Accordion` with an accessible Wishlist heading and `WishlistPanel` as its content.
6. Place a compact two-option toggle beneath the wishlist accordion for List and Calendar, using the established button styles and clear selected-state styling.
7. Mount only the selected `DayList` or `TripCalendar` view, retaining their existing editing, loading, empty-state, and responsive behavior.
8. Keep all visual styling on the existing semantic Tailwind classes and shared component classes; introduce no hard-coded colors or dependencies.

## Layout Considerations

- `WishlistPanel` currently has a `min-h-[60vh]`, so it may make the expanded accordion substantially taller than the activity view. During implementation, keep it inside the accordion without changing wishlist behavior first; adjust only if the agreed interaction model calls for a more compact panel.
- `TripCalendar` currently renders at `md:w-[calc(50vw-3rem)]`, reflecting the split map/detail layout on larger screens. Validate that this remains appropriate when nested in the Activities component, especially on desktop and mobile.
- The page container already scrolls vertically, so the accordion should collapse cleanly without introducing a competing page-level overflow pattern.

## Verification Plan

1. Run `npm run lint` in `event-planner-app-frontend`.
2. Run the frontend TypeScript check/build where workspace disk space permits.
3. Manually verify desktop and mobile layouts:
   - Tips shows the existing insights unchanged.
   - Activities expands/collapses the wishlist.
   - List and Calendar toggles render the correct existing view.
   - Editor/admin interactions still work in wishlist, list, and calendar.
   - Viewer roles remain unable to perform actions already guarded by their child components.
4. Confirm switching outer tabs and activity views does not cause visual overflow or an inaccessible selected state.

## Questions for Product Direction

1. Which top-level tab should be selected when a trip opens? Activities
2. Should the wishlist accordion start collapsed? Yes
3. Should the List/Calendar selection reset to List after leaving Activities, or should it persist for the lifetime of the page visit? Persist via searchParams
4. Do you want the collapsed accordion header to display only **Wishlist**, or also include a count of lists/items? Just the title Wishlists.
5. When the wishlist is expanded, should the selected List/Calendar view remain visible below it, or should expanding the wishlist temporarily hide the itinerary view to reduce the page length? Remain visible.
