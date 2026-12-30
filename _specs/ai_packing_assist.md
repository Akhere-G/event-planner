# Technical Specification: AI Packing Assist Tool

This document outlines the detailed design, database structures, backend AI pipelines, and frontend interfaces for the **AI Packing Assist** tool.

---

## 1. Scope

### In Scope
- **Database Model**: A new `PackingItem` table to store packing list items.
- **Hybrid Collaboration Mode**: Support for both private items ("My Items") and shared items ("Group Gear") for collaboration.
- **AI Generator Engine**: API endpoint utilizing Gemini (`gemini-2.0-flash`) to generate custom packing recommendations.
- **Implicit Weather & Activity Context**: Gemini will infer seasonal weather patterns and parse scheduled events to determine what to pack (e.g., swimwear for swimming, formal wear for gala events).
- **Frontend Checklist Panel**: A tab/subpage in `TripDetails.tsx` displaying the checklist grouped by categories.
- **CRUD Operations**: Support adding custom items, checking/unchecking, editing, and deleting items.

### Out of Scope
- Custom user-defined templates (e.g., "Alpine Skiing Pack" templates).
- Direct external weather API integration (relying on Gemini's weather inference instead).

---

## 2. Backend Plan

### 2.1 Database Model
Create a new file `src/models/packing_item.py` inheriting from `Base` and `AuditMixin`.

```python
# event-planner-app-backend/src/models/packing_item.py

from ..extensions import Base
from sqlalchemy import Integer, String, Boolean, ForeignKey, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime, timezone
from .audit_mixins import AuditMixin

class PackingItem(Base, AuditMixin):
    __tablename__ = "packing_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    itinerary_id: Mapped[int] = mapped_column(Integer, ForeignKey("itineraries.id", ondelete="CASCADE"), index=True)
    
    # Relationship with the creator (private vs shared)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    
    # Item properties
    name: Mapped[str] = mapped_column(String(100))
    category: Mapped[str] = mapped_column(String(50)) # e.g., "Clothing", "Toiletries", "Gear", "Documents", "Misc"
    
    # State tracking
    is_checked: Mapped[bool] = mapped_column(Boolean, default=False)
    is_shared: Mapped[bool] = mapped_column(Boolean, default=False)
    checked_by_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)

    # Relationships
    itinerary: Mapped["Itinerary"] = relationship("Itinerary", back_populates="packing_items")
    user: Mapped["User"] = relationship("User", foreign_keys=[user_id])
    checked_by: Mapped["User"] = relationship("User", foreign_keys=[checked_by_id])
```

Update `src/models/itinerary_model.py` to add the relationship:
```python
packing_items: Mapped[List["PackingItem"]] = relationship(
    "PackingItem", back_populates="itinerary", cascade="all, delete-orphan", passive_deletes=True
)
```

### 2.2 Backend API Endpoints

Add the blueprint `src/routes/packing_routes.py`:
- `GET /itineraries/<int:itinerary_id>/packing`: List all packing items. Returns:
  - All items where `is_shared` is `True`.
  - Items where `is_shared` is `False` AND `user_id` matches the authenticated `user_id`.
- `POST /itineraries/<int:itinerary_id>/packing`: Add an item (manual add). Validates inputs via Marshmallow schema.
- `PATCH /itineraries/<int:itinerary_id>/packing/<int:item_id>`: Check/uncheck, rename, or re-categorize an item. Performs membership authorization check on `itinerary_id`.
- `DELETE /itineraries/<int:itinerary_id>/packing/<int:item_id>`: Delete an item.
- `POST /itineraries/<int:itinerary_id>/packing/generate`: Generate recommendations using AI.

### 2.3 Backend AI Engine

Add `generate_packing_list` in `src/services/ai_services.py`:
- Fetches itinerary details (destination, start/end dates, companion dynamics, and a list of scheduled event names/descriptions).
- Constructs the prompt for Gemini:
  ```python
  prompt = f"""
  You are an expert travel coordinator. Generate a highly customized packing checklist for a trip to {destination}
  from {start_date} to {end_date} (duration: {duration} days).
  
  Trip Profile:
  - Companions: {companions}
  - Scheduled Activities: {activities_list}
  
  1. Infer the typical weather for this destination during the travel dates.
  2. Categorize items into: "Clothing", "Toiletries", "Electronics", "Documents", "Specialty Gear".
  3. Tailor recommendations directly to the activities (e.g. swimwear for pool/beach events, formal clothes for gala dinners).
  4. Tag items as "is_shared": true for group gear/documents, and false for individual clothing/toiletries.
  
  Output MUST be a JSON array only. Format:
  [
    {{"name": "Light Rain Jacket", "category": "Clothing", "is_shared": false}},
    {{"name": "Itinerary Documents", "category": "Documents", "is_shared": true}}
  ]
  """
  ```
- Calls `get_ai_response` and parses the output.
- Bulk creates the records in the database, setting `user_id` for individual items, and `is_shared=True` for group items.

---

## 3. Frontend Plan

### 3.1 Code Architecture
Create a new feature folder: `src/features/packing/`:
- `src/features/packing/apiSlice.ts` (RTK Query integration)
- `src/features/packing/types.ts`
- `src/features/packing/components/PackingChecklist.tsx`
- `src/features/packing/components/PackingCategorySection.tsx`
- `src/features/packing/components/PackingItemRow.tsx`

### 3.2 API Integration
Define endpoints in `src/features/packing/apiSlice.ts`:
- `getPackingItems`: `query({ itineraryId })`
- `addPackingItem`: `mutation({ itineraryId, item })` (invalidates `['PackingItem']`)
- `updatePackingItem`: `mutation({ itineraryId, itemId, updates })` (invalidates `['PackingItem']`)
- `deletePackingItem`: `mutation({ itineraryId, itemId })` (invalidates `['PackingItem']`)
- `generatePackingItems`: `mutation({ itineraryId })` (invalidates `['PackingItem']`)

### 3.3 UI Layout & Screens

#### 1. Packing Checklist Subpanel
Embedded in `TripDetails.tsx` as a navigation tab alongside Activities and Accommodations.
- Sub-tabs: **"My Items"** (personal check-off list) and **"Group Gear"** (collaborative shared check-off list).
- Within each sub-tab, group packing items by category cards (Clothing, Toiletries, Electronics, Documents, Specialty Gear, Misc).
- Display a progress bar reflecting the ratio of checked items.

#### 2. Manual Input
- A lightweight form at the top of the category groups for quick-adding individual items:
  `[ Input: Item Name ] [ Select: Category ] [ Toggle: Share with Group ] [ button: Add ]`

#### 3. AI Generator Banner
- Rendered when the packing checklist is empty:
  `"Get ready for your trip! Let AI analyze your itinerary events and destination weather to generate your custom packing checklist." [ button: Generate Checklist with AI ]`
- When generating, display a beautiful loading skeleton with progressive AI status tips.

---

## 4. Implementation Steps

1. **Database Setup**:
   - Create `src/models/packing_item.py` model.
   - Run `flask db migrate -m "add packing items table"` and `flask db upgrade`.
2. **Backend API Development**:
   - Create service and route controllers for Packing Item CRUD.
   - Implement Gemini API prompting for packing list generation in `ai_services.py`.
   - Setup endpoints and register the routes blueprint in `app.py`.
3. **Frontend API Slice**:
   - Write the RTK Query endpoints for the packing features.
4. **UI Interface Components**:
   - Build `PackingItemRow` and `PackingCategorySection`.
   - Build the parent `PackingChecklist` component with "My Items" vs "Group Gear" tabs.
   - Wire the checklist panel into the `TripDetails` navigation.
5. **Testing & QA**:
   - Perform integration tests validating that private items remain invisible to other itinerary members, while shared items update in real time.

---

## 5. Acceptance Criteria

- Packing items are saved in the database with strict association to `itinerary_id`.
- The AI generator analyzes destination, length of stay, and scheduled events to build recommendations.
- Recommendations correctly classify items into private/shared categories.
- Real-time RTK Query cache invalidation updates checklist items across components.
- Standard error toasts are displayed for failed mutations.
- The checklist interface is responsive and fits perfectly with the project's glassmorphism style rules.
