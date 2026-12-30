# Engineering Specification: Copy Address and Open in Google Maps Buttons

This specification translates [_plans/copy_address_and_maps_buttons.md](../_plans/copy_address_and_maps_buttons.md) into implementation-ready technical work for adding quick address action buttons ("Copy Address" and "Open in Google Maps") to `AccommodationCard` and `WishlistItemCard`, following the pattern established in `EventCard`.

---

## Resolved Product Decisions

| Question | Decision |
| --- | --- |
| **Implementation Approach** | Direct Inline Integration in `AccommodationCard.tsx` and `WishlistItemCard.tsx` to match `EventCard.tsx` styling and avoid introducing unnecessary abstractions. |
| **Wishlist Items Without Address** | Buttons render **only** when `item.address` is defined and non-empty. Items without addresses will omit both action buttons. |
| **Toast Feedback Text** | Use `toast.info("Copied!")` to maintain complete consistency with `EventCard.tsx`. |
| **Google Maps Search Format** | `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)},${encodeURIComponent(address)}`. |
| **Security Standard** | External links opening Google Maps must include `target="_blank"` and `rel="noreferrer"`. |
| **A11y / Accessibility** | Action buttons must include descriptive `title` attributes ("Copy Address" and "Open in Google Maps"). |

---

## 1. Scope

### In Scope

- Update [AccommodationCard.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/accommodations/components/AccommodationCard.tsx) to render Copy Address and Open in Google Maps buttons next to the accommodation address.
- Update [WishlistItemCard.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/wishlist/components/WishlistItemCard.tsx) to render Copy Address and Open in Google Maps buttons next to the wishlist item address (when present).
- Ensure smooth clipboard interaction using `navigator.clipboard.writeText(...)` and toast notification (`toast.info("Copied!")`).
- Ensure all styling adheres to project theme utility classes (`text-text-primary`, `text-brand-primary`, `hover:bg-text-primary/10`, `hover:bg-brand-primary/10`).

### Out of Scope

- Modifying backend models or REST API endpoints.
- Modifying `EventCard.tsx` logic.
- Adding map markers or embedded Google Maps iFrames.

---

## 2. Component Specifications

### 2.1 `AccommodationCard.tsx`

**File Location**: [event-planner-app-frontend/src/features/accommodations/components/AccommodationCard.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/accommodations/components/AccommodationCard.tsx)

#### Imports
- Add `Copy` and `ExternalLink` to the `lucide-react` imports:
  ```typescript
  import {
    MapPin,
    Calendar,
    Edit2,
    Trash2,
    ChevronDown,
    ChevronUp,
    Copy,
    ExternalLink,
  } from "lucide-react";
  ```

#### Component Logic & Render Structure
Modify the address display block (lines 92–95) from:
```tsx
<div className="flex items-center gap-2 text-text-secondary text-sm mt-1">
  <MapPin size={14} />
  <span>{accommodation.address}</span>
</div>
```
To:
```tsx
<div className="flex items-center gap-2 text-text-secondary text-sm mt-1">
  <MapPin size={14} className="shrink-0" />
  <span>{accommodation.address}</span>
  {accommodation.address && (
    <div className="flex items-center gap-1">
      <button
        title="Copy Address"
        className="btn p-1 hover:bg-text-primary/10 rounded transition-colors text-text-primary"
        onClick={() => {
          navigator.clipboard.writeText(accommodation.address);
          toast.info("Copied!");
        }}
      >
        <Copy size={12} />
      </button>
      <a
        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(accommodation.name)},${encodeURIComponent(accommodation.address)}`}
        target="_blank"
        rel="noreferrer"
        className="btn p-1 hover:bg-brand-primary/10 rounded transition-colors text-brand-primary"
        title="Open in Google Maps"
      >
        <ExternalLink size={12} />
      </a>
    </div>
  )}
</div>
```

---

### 2.2 `WishlistItemCard.tsx`

**File Location**: [event-planner-app-frontend/src/features/wishlist/components/WishlistItemCard.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/wishlist/components/WishlistItemCard.tsx)

#### Imports
- Add `Copy` and `ExternalLink` to `lucide-react` imports:
  ```typescript
  import { Calendar, Edit, MapPin, Trash, Copy, ExternalLink } from "lucide-react";
  ```

#### Component Logic & Render Structure
In `WishlistItemView`, modify the `item.address` rendering block (lines 85–90) from:
```tsx
{item.address && (
  <p className=" text-text-secondary flex items-center gap-1 ">
    <MapPin size={10} className="shrink-0 -mb-1/2 " />
    <span>{item.address}</span>
  </p>
)}
```
To:
```tsx
{item.address && (
  <p className="text-text-secondary flex items-center gap-1.5 mt-0.5">
    <MapPin size={10} className="shrink-0 -mb-1/2" />
    <span>{item.address}</span>
    <button
      title="Copy Address"
      className="btn p-0.5 hover:bg-text-primary/10 rounded transition-colors text-text-primary"
      onClick={() => {
        navigator.clipboard.writeText(item.address!);
        toast.info("Copied!");
      }}
    >
      <Copy size={10} />
    </button>
    <a
      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.name)},${encodeURIComponent(item.address)}`}
      target="_blank"
      rel="noreferrer"
      className="btn p-0.5 hover:bg-brand-primary/10 rounded transition-colors text-brand-primary"
      title="Open in Google Maps"
    >
      <ExternalLink size={10} />
    </a>
  </p>
)}
```

---

## 3. Implementation Steps

1. **Update `AccommodationCard.tsx`**:
   - Update Lucide icon imports.
   - Insert copy and map link buttons inside the address row.

2. **Update `WishlistItemCard.tsx`**:
   - Update Lucide icon imports.
   - Insert copy and map link buttons inside the conditional `item.address` section.

3. **Validation & Verification**:
   - Run strict type checking and linter.
   - Build frontend bundle.

---

## 4. Verification & Testing

### Automated Checks
Execute from workspace root:
```bash
npm --prefix event-planner-app-frontend run lint
npm --prefix event-planner-app-frontend run build
```

### Manual Verification Matrix

| Target Component | Condition | Action | Expected Outcome |
| --- | --- | --- | --- |
| `AccommodationCard` | Address present | Click Copy button | Clipboard updated with address string; Toast `Copied!` shown. |
| `AccommodationCard` | Address present | Click Maps button | Opens new browser tab to Google Maps search with name and address. |
| `WishlistItemCard` | Address present | Click Copy button | Clipboard updated with address string; Toast `Copied!` shown. |
| `WishlistItemCard` | Address present | Click Maps button | Opens new browser tab to Google Maps search with name and address. |
| `WishlistItemCard` | Address missing | Inspect Card | No action buttons rendered; no console/runtime errors. |
