# TripTrack Monetization Plan: Stripe Integration

This document outlines the detailed architecture, database schema changes, backend API endpoints, webhook handling logic, and frontend integration flows required to connect Stripe to TripTrack.

---

## 1. Stripe Product & Pricing Strategy

We will configure three pricing offerings in the Stripe Dashboard:

1. **TripTrack Pro Monthly:** $5.99/month (recurring subscription).
2. **TripTrack Pro Annual:** $49.99/year (recurring subscription - 30% savings).
3. **Single Trip Pass:** $3.99 per trip (one-time purchase, unlocking premium features for a specific `itinerary_id` indefinitely).

---

## 2. Database Schema Extensions

We need to tracking billing state in both SQLite (development) and MySQL (production) using SQLAlchemy models.

### User Table Updates

We modify the `User` model to track the billing profile:

* `stripe_customer_id`: `String(100)`, nullable, indexed. Points to the Stripe Customer object.
* `subscription_status`: `String(50)`, default `"free"`. Values: `"free"`, `"active"`, `"trialing"`, `"past_due"`, `"canceled"`.
* `subscription_end`: `DateTime`, nullable. Tracks when the premium period ends.

### Itinerary Table Updates

To support the "Single Trip Pass" microtransaction:

* `is_premium_unlocked`: `Boolean`, default `False`. Set to `True` if the trip was upgraded via a one-time pass.

### Migration Script (SQLAlchemy / Alembic)

```python
# To be generated inside migrations/
def upgrade():
    op.add_column('users', sa.Column('stripe_customer_id', sa.String(length=100), nullable=True))
    op.add_column('users', sa.Column('subscription_status', sa.String(length=50), nullable=False, server_default='free'))
    op.add_column('users', sa.Column('subscription_end', sa.DateTime(), nullable=True))
    op.add_column('itineraries', sa.Column('is_premium_unlocked', sa.Boolean(), nullable=False, server_default='0'))
```

---

## 3. Backend Endpoints (Flask)

We will introduce a new blueprint `/api/billing`:

### `POST /api/billing/create-checkout`

Creates a Stripe Checkout Session for either a subscription or a one-time purchase.

**Request Payload:**

```json
{
  "price_id": "price_123...", // Stripe Price API ID
  "mode": "subscription",     // or "payment" for one-time pass
  "itinerary_id": 12          // Optional: required if mode is "payment"
}
```

**Implementation Sketch:**

```python
import stripe
import os
from flask import Blueprint, request, jsonify, session
from ..models import User, Itinerary
from ..extensions import db

billing_bp = Blueprint("billing", __name__)
stripe.api_key = os.getenv("STRIPE_SECRET_KEY")

@billing_bp.route("/create-checkout", methods=["POST"])
def create_checkout():
    user_id = session.get("user_id")
    if not user_id:
        return jsonify({"success": False, "message": "Unauthorized"}), 401
    
    user = db.session.get(User, user_id)
    data = request.json
    price_id = data.get("price_id")
    mode = data.get("mode") # 'subscription' or 'payment'
    itinerary_id = data.get("itinerary_id")
    
    # Retrieve or create stripe customer
    customer_id = user.stripe_customer_id
    if not customer_id:
        customer = stripe.Customer.create(email=user.email, name=user.username)
        customer_id = customer.id
        user.stripe_customer_id = customer_id
        db.session.commit()

    metadata = {"user_id": user_id}
    if itinerary_id:
        metadata["itinerary_id"] = itinerary_id

    session_params = {
        "customer": customer_id,
        "payment_method_types": ["card"],
        "line_items": [{"price": price_id, "quantity": 1}],
        "mode": mode,
        "success_url": f"{os.getenv('FRONTEND_URL')}/billing/success?session_id={{CHECKOUT_SESSION_ID}}",
        "cancel_url": f"{os.getenv('FRONTEND_URL')}/billing/cancel",
        "metadata": metadata
    }
    
    checkout_session = stripe.checkout.Session.create(**session_params)
    return jsonify({"success": True, "url": checkout_session.url})
```

---

## 4. Webhook Orchestrator

Stripe relies on webhooks to handle asynchronous payment lifecycle events. We must handle the following events:

| Event Type | Action Taken |
| :--- | :--- |
| `checkout.session.completed` | Enable subscription access OR unlock single itinerary pass (based on metadata). |
| `invoice.payment_succeeded` | Update subscription end date. |
| `invoice.payment_failed` | Downgrade user to `"past_due"` state (displays soft paywall). |
| `customer.subscription.deleted` | Revert subscription status to `"free"` (displays hard paywall). |

### Webhook Route Sketch

```python
@billing_bp.route("/webhook", methods=["POST"])
def stripe_webhook():
    payload = request.data
    sig_header = request.headers.get("STRIPE_SIGNATURE")
    endpoint_secret = os.getenv("STRIPE_WEBHOOK_SECRET")

    try:
        event = stripe.Webhook.construct_event(payload, sig_header, endpoint_secret)
    except Exception as e:
        return jsonify({"error": str(e)}), 400

    if event["type"] == "checkout.session.completed":
        session_obj = event["data"]["object"]
        metadata = session_obj.get("metadata", {})
        user_id = metadata.get("user_id")
        itinerary_id = metadata.get("itinerary_id")
        
        if session_obj["mode"] == "payment" and itinerary_id:
            # Upgrade single trip
            itinerary = db.session.get(Itinerary, int(itinerary_id))
            if itinerary:
                itinerary.is_premium_unlocked = True
                db.session.commit()
                
        elif session_obj["mode"] == "subscription":
            # Enable pro plan
            user = db.session.get(User, int(user_id))
            if user:
                user.subscription_status = "active"
                user.stripe_subscription_id = session_obj.get("subscription")
                db.session.commit()

    return jsonify({"success": True}), 200
```

---

## 5. Frontend Subscription Flows

1. **Checkout Activation:** Users click "Upgrade" -> Trigger API request to `/api/billing/create-checkout` -> Redirect user to `stripe.checkout.Session.url`.
2. **Billing Portal Redirect:** Add a "Manage Subscription" button in `Settings.tsx` pointing to Stripe's Customer Portal URL:

    ```python
    @billing_bp.route("/customer-portal", methods=["POST"])
    def customer_portal():
        user = db.session.get(User, session["user_id"])
        portal_session = stripe.billing_portal.Session.create(
            customer=user.stripe_customer_id,
            return_url=f"{os.getenv('FRONTEND_URL')}/settings"
        )
        return jsonify({"url": portal_session.url})
    ```

3. **UI Updates:** In the React state manager (Redux), the profile fetch should populate `is_premium` globally, showing or hiding subscription tags.
