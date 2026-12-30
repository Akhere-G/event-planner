# Feature Ideas: Competing with Wanderlog, Layla & Mindtrip

A brainstormed list of features to push this app's AI-powered trip planning closer to (and past) Wanderlog, Layla, and Mindtrip.

**What we already have** (so these ideas are additive, not duplicative): trips, itineraries, calendar/event views, accommodations tracking, wishlist + voting, packing lists, role-based sharing/invites + anonymous shareable links, Google Maps integration (markers, place search, directions), AI-generated trip insights/suggestions/itinerary optimization/packing lists, and in-app + push notifications.

---

## 1. AI Trip Generation & Chat
- **Conversational trip builder** — "Plan me a 5-day Tokyo trip for a couple who likes food and art" generates a full draft itinerary in one shot, editable afterward. This is Layla and Mindtrip's signature hook and the biggest gap vs. our current form-based trip creation.
- **Natural-language itinerary editing** — "Move dinner to 7pm" or "swap day 3's museum for something outdoors" applied via chat instead of manual drag/edit.
- **AI re-planning on disruption** — if a flight is delayed or weather turns bad, proactively suggest itinerary adjustments.
- **AI reasoning shown to the user** — when the AI suggests a place or reorders a day, show a one-line "why" (e.g., "near your hotel, matches your food interest") to build trust, something competitors often skip but which differentiates well.

## 2. Budgeting & Expenses
- **Per-trip budget tracker** — set a target budget, log actual costs against it, view burn-down by category (lodging, food, activities). Currently absent from the app entirely — this is table stakes for Wanderlog.
- **Expense splitting** — Splitwise-style splitting of shared costs among trip collaborators, with settle-up summary.
- **Currency conversion** — auto-convert costs to the user's home currency using live rates.
- **AI cost estimates** — when the AI suggests an activity/restaurant, attach an estimated price tier so it feeds directly into the budget.

## 3. Discovery & Recommendations
- **Personalized recommendations** — surface places/restaurants based on the user's past trips and stated preferences, not just generic "popular nearby" results.
- **Trending destinations / inspiration feed** — a discovery page for users without a trip yet, to hook top-of-funnel users the way Mindtrip's home feed does.
- **Social proof** — show reviews/photos from other users of this app who've been to the same place, not just generic Google ratings.
- **"Travelers like you" collaborative filtering** — recommend destinations/activities based on similar users' trips.

## 4. Booking & Logistics Integration
- **Flight/hotel price tracking** — track prices for saved flights/hotels and alert on drops, or deep-link to booking partners.
- **Real-time flight status** — pull live flight status into the itinerary so delays are visible without leaving the app.
- **Visa / entry requirement checks** — flag visa, passport validity, or vaccination requirements based on destination + traveler nationality.
- **Weather forecast per itinerary day** — show forecast inline on each day view, useful both for planning and for the AI re-planning feature above.

## 5. Calendar & External Sync
- **Export to Google/Apple Calendar** — generate an ICS feed or one-way export of the itinerary. Currently absent and a common expectation.
- **Two-way sync** — changes in the external calendar reflect back into the trip (stretch goal, higher complexity).
- **Conflict detection** — warn if a trip day overlaps with existing events on the user's connected personal calendar.

## 6. Collaboration & Social
- **Live co-editing** — multiple collaborators editing the itinerary simultaneously with presence indicators, beyond the current invite/role model.
- **In-trip group chat** — a lightweight chat thread scoped to the trip, instead of coordinating in an external app.
- **Decision polls** — extend the existing wishlist voting pattern to general group decisions ("which night for the fancy dinner?").
- **Public trip templates** — let users publish a finished itinerary as a cloneable public template, driving organic discovery/growth the way Wanderlog's public itinerary library does.

## 7. Offline & On-the-Go
- **Offline itinerary/map access** — cache the current trip's itinerary and map data for use without a connection, important for international travel.
- **Day-of smart notifications** — "Leave now to make your 7pm reservation" based on current location and travel time, extending the existing notification system.
- **Check-in reminders** — flight check-in, hotel check-in/out reminders tied to saved bookings.

## 8. Personalization & Gamification
- **Travel preference profile** — pace (relaxed vs. packed), budget tier, interests (food, nature, nightlife) that tunes all AI suggestions across trips.
- **Trip recap / stats** — countries visited, distance traveled, a shareable end-of-trip recap page (strong social/viral loop, similar to Spotify Wrapped-style recaps).
- **Achievements/badges** — lightweight gamification for milestones (first trip, 5 countries, etc.) to improve retention.

## 9. Document & Travel Management
- **Travel document storage** — attach passport/visa scans and booking confirmations per trip, with expiry reminders.
- **Smart packing suggestions** — extend the existing AI packing list to factor in destination climate/weather and trip activities automatically.
- **Itinerary export/share page** — generate a polished, public-readable PDF or web page of the finished itinerary to share with non-users (travel agents, family, etc.).

---

### Suggested starting point
If prioritizing for competitive parity + differentiation with the least lift given the current stack:
1. **Budget tracking** (biggest functional gap vs. all three competitors)
2. **Conversational AI trip builder** (biggest experience gap vs. Layla/Mindtrip, and builds on existing `ai_services.py`)
3. **Calendar export (ICS)** (small lift, commonly expected)
