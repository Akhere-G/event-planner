# TripTrack Feature Plan: Wishlist Voting System

This document outlines the design, database schemas, API routes, and user interfaces for the **Wishlist Voting System**. This feature lets group members collaborate by voting on brainstormed activities, helping trip administrators see group preferences and schedule the most popular activities.

---

## 1. Feature Workflow

```mermaid
stateDiagram-v2
    [*] --> Wishlist: Item Added by Group Member
    Wishlist --> Voting: Group Members Cast Votes (Upvote/Downvote)
    Voting --> AdminReview: Votes Aggregated & Sorted in Admin Dashboard
    AdminReview --> Itinerary: Admin Selects "Promote" & Schedules Event
    Itinerary --> [*]
```

1. **Item Brainstorming:** Any collaborator adds a spot (e.g., "Le Comptoir Restaurant") to the Wishlist Sandbox.
2. **Casting Votes:** Group members (Admins, Editors, and Viewers) click an upvote icon. They can see total vote counts and who voted for what.
3. **Admin Curation:** Trip Admins view wishlist items sorted by vote popularity.
4. **Event Promotion:** The Admin clicks "Schedule", enters the day/time, and the item moves to the scheduled calendar itinerary.

---

## 2. Database Schema Design

We need to track votes uniquely per user and wishlist item to prevent duplicate voting.

```python
# event-planner-app-backend/src/models/wishlist_vote.py

from ..extensions import Base
from sqlalchemy import Integer, String, ForeignKey, UniqueConstraint, DateTime
from sqlalchemy.orm import Mapped, mapped_column
from datetime import datetime, timezone

class WishlistVote(Base):
    __tablename__ = "wishlist_votes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    wishlist_item_id: Mapped[int] = mapped_column(Integer, ForeignKey("wishlist_items.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"))
    
    # Vote type: 'upvote' (+1) or 'downvote' (-1)
    value: Mapped[int] = mapped_column(Integer, default=1)
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))

    # Prevent a user from voting multiple times on the same item
    __table_args__ = (
        UniqueConstraint("wishlist_item_id", "user_id", name="uq_user_item_vote"),
    )
```

---

## 3. Backend API Endpoints

We will integrate voting into the wishlist routing layer:

### `POST /api/wishlists/items/<int:item_id>/vote`

Casts or updates a user's vote. If the user sends the same vote type, toggle it off (remove vote).

**Payload:**

```json
{
  "value": 1 // 1 for upvote, -1 for downvote (if downvotes are supported)
}
```

### `GET /api/wishlists/items/<int:item_id>/voters`

Returns details of users who voted on the item (helps groups coordinate).

```json
{
  "upvotes_count": 4,
  "voters": [
    {"user_id": 1, "username": "Akhere", "vote": 1},
    {"user_id": 3, "username": "Sarah", "vote": 1}
  ]
}
```

---

## 4. Open-Ended Questions for Review

Please review these design details to finalize the voting system rules:

> [!IMPORTANT]
> **Q1: What voting mechanic should we implement?**
>
> * *Option B (Upvotes & Downvotes):* Support both positive and negative signals (like Reddit), allowing users to downvote places they do not want to visit.
> [!NOTE]
> **Q2: Should voting be anonymous?**
>
> * *Option A (Transparent):* Users can click a count badge and see exactly who voted (e.g. *"Sarah, Akhere, and John voted for this"*). This is ideal for collaborative trip planning.
> [!TIP]
> **Q3: Can "Viewer" roles vote?**
> Currently, the system has `ADMIN`, `EDITOR`, and `VIEWER` roles.
>
> * Should Viewers (e.g., family members who can't edit the schedule directly) be allowed to cast votes to voice their preferences, or should voting be limited to Editors and Admins? Viewers can vote.
