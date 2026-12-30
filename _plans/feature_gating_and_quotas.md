# TripTrack Monetization Plan: Feature Gating & Quotas

To incentivize premium subscription upgrades, the application must enforce distinct resource quotas and premium boundaries on the backend and frontend. This document describes the integration of feature gating logic, quota check mechanisms, and user intervention UI flows.

---

## 1. Feature Allocation Matrix

Below is the proposed breakdown of which features are restricted by paywalls or quotas:

| Feature / Action | Free Tier Limit | Pro / Trip Pass Unlock | Gated Layer |
| :--- | :--- | :--- | :--- |
| **Max Active Trips** | 2 trips | Unlimited | Backend (POST `/itineraries`) & Frontend UI |
| **Collaborators** | Max 1 invite | Unlimited | Backend (POST `/invites`) & Frontend UI |
| **AI Day Suggestion** | 2 queries per month total | Unlimited | Backend (POST `/suggest-events`) & Frontend UI |
| **AI Day Route Optimisation** | 2 queries per month total | Unlimited | Backend (POST `/optimise-events`) & Frontend UI |
| **Premium Themes** | Default themes only | All 15+ Premium Themes | Frontend UI CSS class selection |
| **PDF Export** | Not available | Full high-quality PDF downloads | Backend `/itinerary/export-pdf` & Frontend UI |

---

## 2. Quota Database Design

To track queries and quotas without complex log analysis, we will implement a lightweight audit table to record usage.

### SQLAlchemy Usage Log Model (`src/models/usage_log.py`)

```python
from ..extensions import Base
from sqlalchemy import Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column
from datetime import datetime, timezone

class UsageLog(Base):
    __tablename__ = "usage_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), index=True)
    action_type: Mapped[str] = mapped_column(String(50)) # e.g. "ai_suggest", "ai_optimise"
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
```

---

## 3. Backend Gating & Enforcement

We will implement utility checks inside our backend services to verify active plan status before fulfilling transactions.

### Helper Method: `check_quota(user_id, action_type, monthly_limit)`

Checks if a user is within their monthly quota.

```python
from datetime import datetime, timedelta, timezone
from sqlalchemy import select, func
from ..models import User, UsageLog
from ..extensions import db

def verify_action_access(user_id: int, action_type: str, itinerary_id: int = None) -> bool:
    # 1. Premium users have unlimited access
    user = db.session.get(User, user_id)
    if user and user.subscription_status in ["active", "trialing"]:
        return True
        
    # 2. Check if a single trip pass exists for this itinerary
    if itinerary_id:
        from ..models import Itinerary
        itinerary = db.session.get(Itinerary, itinerary_id)
        if itinerary and itinerary.is_premium_unlocked:
            return True

    # 3. Free users are checked against monthly quota
    one_month_ago = datetime.now(timezone.utc) - timedelta(days=30)
    query = select(func.count(UsageLog.id)).where(
        UsageLog.user_id == user_id,
        UsageLog.action_type == action_type,
        UsageLog.created_at >= one_month_ago
    )
    usage_count = db.session.scalar(query) or 0
    
    # AI actions limit = 2 per 30-day window
    limit = 2
    if usage_count >= limit:
        return False
        
    # Record usage if below limit
    log = UsageLog(user_id=user_id, action_type=action_type)
    db.session.add(log)
    db.session.commit()
    return True
```

### Route Integration Pattern

We integrate the verification routine directly into endpoints (e.g. inside `event-planner-app-backend/src/routes/ai_routes.py`):

```python
@ai_bp.route("/suggest-events/<int:itinerary_id>", methods=["POST"])
@login_required
def get_event_suggestions_route(user_id: int, itinerary_id: int):
    # Enforce premium / quota check
    if not verify_action_access(user_id, "ai_suggest", itinerary_id):
        return api_response(
            success=False,
            error="QUOTA_EXCEEDED",
            message="You have exhausted your free monthly AI suggestions. Upgrade to TripTrack Pro for unlimited generation.",
            status_code=403
        )
    
    # ... Rest of suggestion logic
```

---

## 4. Frontend UI Intercepts & Paywalls

The client application must seamlessly guide users to conversion instead of presenting flat raw errors.

### 1. Quota Check on Action Trigger

Before firing an API call for AI generation or optimization, check local user limits:

* Frontend auth checks profile metadata: `{ user: { isPremium: false, remainingAiCredits: 0 } }`.
* If limits are zero, immediately render a conversion modal overlay instead of posting to the backend.

### 2. High-Converting Paywall Modal

Design a dedicated React components (e.g., `src/components/PaywallModal.tsx`):

* **Visual Highlights:** Glassmorphic background blur, subtle gradients, and gold-hued premium labels.
* **Pricing Comparison Grid:** Show side-by-side advantages of Pro.
* **Call-to-Action (CTA):** "Upgrade Instantly for $5.99" or "Unlock This Trip for $3.99".
* **Social Proof / Core Value Pitch:** *"Let AI handle routing, save up to 4 hours per trip planning."*

### 3. Progressive Feature Locking

* **Itinerary Page:** If a user has 2 itineraries and clicks "Create New Trip", disable the submit button and show a tooltipped caption: *"Free plan is limited to 2 active trips. Upgrade to Pro to plan your next adventure!"*
* **Collaborators Panel:** If there is already 1 active collaborator, hide the invite form and show a banner: *"Upgrade to Pro to add unlimited trip planners."*
