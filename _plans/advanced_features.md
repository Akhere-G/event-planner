# TripTrack Monetization Plan: Advanced Features Roadmap

This planning document outlines the architecture, database models, user flows, and technical implementation strategies for six advanced premium and collaborative features.

---

## 1. AI Packing Assist Tool

An interactive checklist assistant that suggests items based on destinations, weather patterns, and specific user activities.

### System Architecture

1. **AI Engine:** The backend invokes Gemini 2.0 Flash with weather metadata (fetched from a public weather API or Gemini itself) and user profile metadata (e.g. traveling with kids, doing adventure sports, formal dinners).
2. **State Management:** Lists are structured in a schema and synchronized dynamically so multiple users in a trip can check/uncheck items in real-time.

### Database Design (`src/models/packing_list.py`)

```python
class PackingItem(Base):
    __tablename__ = "packing_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    itinerary_id: Mapped[int] = mapped_column(Integer, ForeignKey("itineraries.id"), index=True)
    item_name: Mapped[str] = mapped_column(String(100))
    category: Mapped[str] = mapped_column(String(50)) # e.g. "Clothing", "Electronics", "Documents"
    is_packed: Mapped[bool] = mapped_column(Boolean, default=False)
    packed_by_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
```

---

## 2. Trip Wishlist & Custom Lists

Allows users to brainstorm and pool ideas in category lists (e.g., "Food Spots", "Sightseeing", "Late Night Bars") prior to assigning them to specific dates in the itinerary list.

### Frontend Integration (`TripDetails.tsx`)

1. **Placement:** Implement a collapsible sidebar or secondary tab called "Wishlist & Sandbox" alongside the main "Plans" (List/Calendar) view.
2. **User Flow:**
    * Users can search Google Places or manually enter places and put them in custom-made categories.
    * Each item is rendered as a compact card containing coordinates, descriptions, and a visual tag.
    * **Day Planner Promotion:** Cards feature a "+" action which opens a day picker modal or supports dragging directly into the `DayList` component.

### Database Design (`src/models/wishlist_model.py`)

```python
class WishlistItem(Base):
    __tablename__ = "wishlist_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    itinerary_id: Mapped[int] = mapped_column(Integer, ForeignKey("itineraries.id"), index=True)
    category_name: Mapped[str] = mapped_column(String(50)) # e.g. "restaurants"
    name: Mapped[str] = mapped_column(String(100))
    address: Mapped[str] = mapped_column(String(200), nullable=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=True)
    longitude: Mapped[float] = mapped_column(Float, nullable=True)
    created_by_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
```

---

## 3. Wishlist Voting System

Enables collaborative decision-making. Group members vote on wishlist spots, letting the trip organizer know which spots are highly desired.

### Backend Mechanics

1. **Relationship:** A many-to-many relationship mapping `users` to `wishlist_items` to record votes and prevent duplicate voting:

    ```python
    class WishlistVote(Base):
        __tablename__ = "wishlist_votes"
        id: Mapped[int] = mapped_column(Integer, primary_key=True)
        wishlist_item_id: Mapped[int] = mapped_column(Integer, ForeignKey("wishlist_items.id"), index=True)
        user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
        vote_type: Mapped[str] = mapped_column(String(10)) # "upvote" or "downvote"
    ```

2. **Admin Review & Promotion:**
    * Organizers (Admins) see wishlist items ordered by net votes.
    * Admins can click "Promote to Day" to move the item from `WishlistItem` to `ItineraryEvent` (scheduling it), automatically notifying the group.

---

## 4. Document Vault

A secure, encrypted repository for travel files like tickets, reservation printouts, travel insurance details, and identification copies.

### Secure File Storage Strategy

1. **Storage Providers:** Documents will be stored in an S3-compatible cloud storage block (e.g. AWS S3, Google Cloud Storage, or MinIO locally) using hashed UUID filenames to prevent enumeration attacks.
2. **Encryption:** Files can be encrypted at-rest using AES-256 (via cryptography libraries in Python) with keys bound to the trip ID.
3. **Permissions Guard:** The Flask server serves documents via sign-signed expiring download URLs, checking the requester's `ItineraryUser` role to verify access.

---

## 5. Flights, Hotels & Car Rental Affiliate Search

A travel booking aggregator dashboard where users search and secure bookings directly from our layout.

### Technical Setup

1. **API Integrations:** Query meta-search aggregators or use affiliate deep-links via Travelpayouts APIs:
    * *Flights:* WayAway / Jetradar search forms.
    * *Hotels:* Booking.com search widgets or HotelsCombined.
    * *Rentals:* Rentalcars.com search deep-links.
2. **Revenue Capture:** Every ticket or room booked embeds our tracking query parameters (`?marker=YOUR_ID`). When payment settles, the affiliate commission triggers a postback.

---

## 6. Document & Instagram Image Exporter

Allows users to print physical copies of schedules or share travel layouts on social media.

### Document Exporter

* **Format Options:** PDF, CSV, and markdown text printouts.
* **Implementation:** Render a styled HTML print template or use a python library (e.g., `Weasyprint` or `xhtml2pdf`) to create a document complete with dates, events, addresses, and maps.

### Instagram Image Exporter (9:16 Aspect Ratio)

* **Concept:** A "Share to Story" feature displaying a beautiful travel collage card (e.g. destination name, theme colors, and major highlights).
* **Implementation:**
    1. *Frontend Canvas Method (Recommended):* Use `html2canvas` or the Canvas API to draw a high-contrast 1080x1920 graphic from user data.
    2. *Download Trigger:* Create an export drawer showing the generated image preview with a download button, letting users easily post it as an Instagram Story.
