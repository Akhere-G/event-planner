# Engineering Specification: Trip Wishlist & Custom Lists

This document serves as the technical specification for implementing the **Trip Wishlist & Custom Lists** feature in TripTrack. It details the step-by-step instructions, backend schemas, API endpoints, frontend state integration, and edge-case resolutions.

---

## 1. Database Schema Specification

We will define two new database models in the backend: `WishlistCategory` (representing custom lists like "Restaurants") and `WishlistItem` (representing specific destinations/ideas).

###  QLAlchemy Models (`event-planner-app-backend/src/models/wishlist.py`)

```python
from ..extensions import Base
from sqlalchemy import Integer, String, Float, ForeignKey, UniqueConstraint, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime, timezone

class WishlistCategory(Base):
    __tablename__ = "wishlist_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    itinerary_id: Mapped[int] = mapped_column(Integer, ForeignKey("itineraries.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(50)) # e.g., "Bars"
    
    # Relationships
    items: Mapped[list["WishlistItem"]] = relationship(
        back_populates="category", 
        cascade="all, delete-orphan",
        passive_deletes=True
    )
    
    # Restrict categories to be unique per itinerary
    __table_args__ = (
        UniqueConstraint("itinerary_id", "name", name="uq_itinerary_category_name"),
    )

class WishlistItem(Base):
    __tablename__ = "wishlist_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    category_id: Mapped[int] = mapped_column(Integer, ForeignKey("wishlist_categories.id", ondelete="CASCADE"), index=True)
    
    # Venue Info
    name: Mapped[str] = mapped_column(String(100))
    address: Mapped[str] = mapped_column(String(250), nullable=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=True)
    longitude: Mapped[float] = mapped_column(Float, nullable=True)
    description: Mapped[str] = mapped_column(String(500), nullable=True)
    place_id: Mapped[str] = mapped_column(String(100), nullable=True) # Google Places identifier

    # State & Audit Logs
    is_promoted: Mapped[bool] = mapped_column(Boolean, default=False)
    created_by_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))

    category: Mapped["WishlistCategory"] = relationship(back_populates="items")
```

---

## 2. API Contract Specification (REST Endpoints)

A new blueprint prefix `/api/itineraries/<int:itinerary_id>/wishlist` will be registered. All write operations require `@login_required` and roles `[UserRole.ADMIN, UserRole.EDITOR]`.

### Endpoints Details

#### 1. Fetch Wishlist Layout

* **Path:** `GET /api/itineraries/<int:itinerary_id>/wishlist`
* **Response:** (200 OK)

    ```json
    {
      "success": true,
      "data": [
        {
          "id": 1,
          "name": "Cool Bars",
          "items": [
            {
              "id": 12,
              "name": "Tokyo Neon Room",
              "address": "Shibuya, Tokyo",
              "latitude": 35.658,
              "longitude": 139.701,
              "description": "Fun themed drinks",
              "isPromoted": false
            }
          ]
        }
      ]
    }
    ```

#### 2. Create Category

* **Path:** `POST /api/itineraries/<int:itinerary_id>/wishlist/categories`
* **Payload:** `{"name": "Restaurants"}`
* **Response:** (201 Created) `{"success": true, "data": {"id": 2, "name": "Restaurants"}}`

#### 3. Create Item

* **Path:** `POST /api/itineraries/<int:itinerary_id>/wishlist/items`
* **Payload:**

    ```json
    {
      "categoryId": 1,
      "name": "Louvre Museum",
      "address": "Paris, France",
      "latitude": 48.860,
      "longitude": 2.337,
      "description": "Main art gallery tour"
    }
    ```

* **Response:** (201 Created) `{"success": true, "data": {...}}`

#### 4. Delete Item

* **Path:** `DELETE /api/itineraries/<int:itinerary_id>/wishlist/items/<int:item_id>`
* **Response:** (200 OK) `{"success": true, "data": {"deletedId": 12}}`

#### 5. Promote Item to Scheduled Event

* **Path:** `POST /api/itineraries/<int:itinerary_id>/wishlist/items/<int:item_id>/promote`
* **Payload:**

    ```json
    {
      "startAt": "2026-10-15T10:00:00Z",
      "endAt": "2026-10-15T12:00:00Z"
    }
    ```

* **Response:** (200 OK) returns the newly created scheduled `ItineraryEvent` schema.

---

## 3. Frontend Integration Specification (Redux & UI)

### A. Redux Toolkit Query Setup

Extend [apiSlice.ts](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/api/apiSlice.ts) tags list to include `"Wishlists"`. Create a modular slice `src/features/trips/services/wishlistApiSlice.ts`:

```typescript
import { apiSlice } from "../../api/apiSlice";

export const wishlistApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getWishlists: builder.query({
      query: (itineraryId) => `/itineraries/${itineraryId}/wishlist`,
      providesTags: ["Wishlists"],
    }),
    createCategory: builder.mutation({
      query: ({ itineraryId, name }) => ({
        url: `/itineraries/${itineraryId}/wishlist/categories`,
        method: "POST",
        body: { name },
      }),
      invalidatesTags: ["Wishlists"],
    }),
    createWishlistItem: builder.mutation({
      query: ({ itineraryId, ...itemData }) => ({
        url: `/itineraries/${itineraryId}/wishlist/items`,
        method: "POST",
        body: itemData,
      }),
      invalidatesTags: ["Wishlists"],
    }),
    promoteWishlistItem: builder.mutation({
      query: ({ itineraryId, itemId, startAt, endAt }) => ({
        url: `/itineraries/${itineraryId}/wishlist/items/${itemId}/promote`,
        method: "POST",
        body: { startAt, endAt },
      }),
      invalidatesTags: ["Wishlists", "Events"], // Reload events list automatically!
    }),
  }),
});
```

### B. UI Component Modifications ([TripDetails.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/trips/components/TripDetails.tsx))

1. **Wishlist Drawer Component:** Create `src/features/trips/components/WishlistDrawer.tsx`.
2. **Mounting:** Include the drawer inside `TripDetails.tsx` next to the plan columns:

    ```tsx   
    export default function TripDetails(trip: Trip) {
      const [isWishlistOpen, setIsWishlistOpen] = useState(false);
      return (
        <div className="flex gap-6 relative">
          <div className="flex-1 flex flex-col gap-6">
             {/* Existing DayList or TripCalendar goes here */}
          </div>
          {isWishlistOpen && (
            <WishlistDrawer itineraryId={trip.id} role={trip.role} />
          )}
        </div>
      );
    }
    ```

3. **Accordion & Input Views:** Render categories in collapsible Accordion bars. Integrate a Places autocomplete input inside the add-item form.

---

## 4. Edge Cases & Technical Considerations

### 1. Deleting Categories containing items

* **The Issue:** If a user deletes a category that contains active items, it could cause orphaned records or foreign key constraint checks to fail in MySQL.
* **The Fix:** We bind the foreign key relation in the database with `ondelete="CASCADE"`. SQLAlchemy models also have `cascade="all, delete-orphan"` so parent-category removal automatically cleans up items cleanly.

### 2. Multi-user concurrent writes

* **The Issue:** Two users add an item to the same category simultaneously. If one user renames a category while another inserts an item, a conflict arises.
* **The Fix:** Database lookups check if the target `category_id` exists. If not, return a structured `BadRequestError` with status code 400. Invalidation tags in Redux RTK Query (`providesTags` & `invalidatesTags`) force state sync across browsers.

### 3. Promoting Items Without Coordinates

* **The Issue:** A wishlist item created manually has no location parameters (`latitude`/`longitude`). Promoting it to an itinerary event could result in coordinate errors on the Map components.
* **The Fix:** Event schemas must accommodate `None` coordinate options. Maps views filter out events with empty coordinates instead of crashing.
