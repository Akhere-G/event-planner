# TripTrack Feature Plan: AI Packing Assist Tool

This document outlines the design, database structures, backend AI pipelines, and frontend interfaces for the **AI Packing Assist** tool.

---

## 1. Feature Overview

The AI Packing Assist tool generates a customized packing checklist for a trip. Instead of static, generic lists, it parses:

* **Destination & Duration:** Weather variations and length of stay.
* **Itinerary Activities:** Detects scheduled events (e.g., if "Snorkelling" or "Fine Dining" are on the calendar, it suggests swimwear or formal wear).
* **Travel Dynamics:** Solo vs. family trip, transport type, and interests.

---

## 2. Database Schema Design

We need to track checklist items per trip. A shared checklist model ensures real-time group collaboration.

```python
# event-planner-app-backend/src/models/packing_list.py

from ..extensions import Base
from sqlalchemy import Integer, String, Boolean, ForeignKey, DateTime
from sqlalchemy.orm import Mapped, mapped_column
from datetime import datetime, timezone

class PackingItem(Base):
    __tablename__ = "packing_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    itinerary_id: Mapped[int] = mapped_column(Integer, ForeignKey("itineraries.id"), index=True)
    
    # Item properties
    name: Mapped[str] = mapped_column(String(100))
    category: Mapped[str] = mapped_column(String(50)) # "Clothing", "Toiletries", "Gear", "Documents", "Misc"
    
    # State tracking
    is_checked: Mapped[bool] = mapped_column(Boolean, default=False)
    checked_by_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    
    # Log information
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
```

---

## 3. Backend AI Engine & API

### `POST /api/itineraries/<int:itinerary_id>/packing/generate`

Gathers itinerary parameters and prompts Gemini to build a structured JSON packing list.

#### Prompt Design Pattern

```python
def generate_packing_list_prompt(destination, duration, weather_desc, activities, companions):
    return f"""
    You are an expert travel coordinator. Generate a highly customized packing list for a trip to {destination} 
    lasting {duration} days.
    
    Context:
    - Weather expected: {weather_desc}
    - Companion dynamic: {companions}
    - Activities scheduled: {', '.join(activities)}
    
    Categorize items into: "Clothing", "Toiletries", "Electronics", "Documents", "Specialty Gear".
    Provide recommended counts for clothing based on duration.
    
    Output strictly a JSON array of objects with keys: "name", "category". Do not include markdown wraps.
    Example:
    [
      {{"name": "Lightweight Rain Jacket", "category": "Clothing"}},
      {{"name": "Hiking Boots", "category": "Specialty Gear"}}
    ]
    """
```

---

## 4. Frontend UI Design

1. **Placement:** Access via a tab/button within [TripDetails.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/trips/components/TripDetails.tsx) labeled "Packing Checklist".
2. **Layout:**
    * **Category Groups:** Display cards grouped by category columns (Clothing, Gear, etc.).
    * **Quick Add Input:** Allow manually appending custom items instantly.
    * **AI Generate Banner:** A prominent CTA for free users to generate the list with AI.
    * **Live Checkboxes:** Tapping an item triggers an immediate backend update via Redux RTK Query, reflecting checked states across group devices.

---

## 5. Open Questions for Review

Please review the following design and architectural questions to finalize this implementation:

> [!IMPORTANT]
> **Q1: Shared vs. Individual Lists?**
> Currently, the schema specifies a single packing list shared across the entire itinerary (`itinerary_id`).
>
> * *Option C (Hybrid - Recommended):* Maintain a single list, but categorize items into "My Items" (private) and "Group Gear" (shared).
> [!NOTE]
> **Q2: Real-time Weather Fetching?**
>
> * *Option B:* Prompt Gemini to infer seasonal weather expectations (e.g., *"What is the typical weather in Tokyo in October?"*). Option B requires no additional external API keys.
> [!TIP]
> **Q3: Custom Packing Templates?**
> Do we want to support user-defined custom templates? E.g., a user can save an "Alpine Skiing Pack" template and instantly load it into any future winter trip.
> No, that is out of scope
