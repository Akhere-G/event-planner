# TripTrack Feature Plan: Trip Wishlist & Custom Lists

This document outlines the architecture, database representation, and UI integration for the **Trip Wishlist & Custom Lists** feature. This feature allows group planners to brainstorm, category-organize, and aggregate travel ideas prior to scheduling them onto specific days in the itinerary.

---

## 1. User Experience & UI Integration

We will integrate the Wishlist panel directly into [TripDetails.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/trips/components/TripDetails.tsx).

### UI Layout

* **The Sandbox Panel:** A collapsible side drawer or secondary view tab adjacent to the main "Plans" timeline.
* **Custom Lists:** Users can create categories (tabs or accordion sections) like *"Cool Bars"*, *"Art Museums"*, or *"Must-Try Pasta"*.
* **Google Maps Pinning:** Wishlist items can be toggled on/off the Google Map as hollow or secondary colored pins (e.g., gold stars) to help planners visualize spatial clustering before booking.
* **Promotion to Itinerary:** Each card features a "Schedule" CTA. Clicking it opens a modal requesting Date, Start Time, and End Time, converting the wishlist item into a scheduled `ItineraryEvent`.

---

## 2. Database Schema Design

We need database models to represent custom lists (categories) and the items within them.

```python
# event-planner-app-backend/src/models/wishlist.py

from ..extensions import Base
from sqlalchemy import Integer, String, Float, ForeignKey, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime, timezone

class WishlistCategory(Base):
    __tablename__ = "wishlist_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    itinerary_id: Mapped[int] = mapped_column(Integer, ForeignKey("itineraries.id"), index=True)
    name: Mapped[str] = mapped_column(String(50)) # e.g. "Cool Bars", "Food Spots"
    
    items: Mapped[list["WishlistItem"]] = relationship(back_populates="category", cascade="all, delete-orphan")


class WishlistItem(Base):
    __tablename__ = "wishlist_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    category_id: Mapped[int] = mapped_column(Integer, ForeignKey("wishlist_categories.id"), index=True)
    
    # Event data
    name: Mapped[str] = mapped_column(String(100))
    address: Mapped[str] = mapped_column(String(200), nullable=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=True)
    longitude: Mapped[float] = mapped_column(Float, nullable=True)
    description: Mapped[str] = mapped_column(String(500), nullable=True)
    
    # Audit log
    created_by_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))

    category: Mapped["WishlistCategory"] = relationship(back_populates="items")
```

---

## 3. Backend REST API Structure

We will add a new set of routes in a blueprint `/api/itineraries/<int:itinerary_id>/wishlist`:

1. `GET /` -> Returns all categories and their items for the trip.
2. `POST /categories` -> Creates a custom category (e.g. `{"name": "Beaches"}`).
3. `POST /items` -> Creates an item inside a category.
4. `POST /items/<int:item_id>/promote` -> Promotes a wishlist item. It receives the `date`, `start_at`, and `end_at` parameters, inserts a new `Event` record, and handles the wishlist item lifecycle.
5. `DELETE /items/<int:item_id>` -> Deletes an item from the wishlist.

---

## 4. Open-Ended Questions for Review

Please review the following design questions to define the scope of the Wishlist system:

> [!IMPORTANT]
> **Q1: What happens to a Wishlist Item when it is promoted?**
> When a user schedules a wishlist spot onto a trip day:
>
> * *Option A (Move):* The item is deleted from the wishlist database and converted entirely into a scheduled itinerary Event.
> [!NOTE]
> **Q2: Scheduling Interaction (Drag-and-Drop vs. Picker Modal)?**
>
> * *Option B:* Click a "Schedule" button on the item card to open a simple modal form where the user selects the day, start time, and end time.
> Would you prefer to start with Option B for rapid prototyping, or prioritize Option A from day one?
> [!TIP]
> **Q3: Search Integration?**
> When adding items to the wishlist:
>
> * Do users search using Google Places (autocompleting name, address, coordinates)?
> * Or do they enter plain text descriptions?
> * Or should we allow both (search autocomplete with a manual override)? Allow both using the LocationInput component
