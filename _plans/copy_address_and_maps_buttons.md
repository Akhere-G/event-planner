# Plan: Add Copy Address and Open in Google Maps Buttons to Accommodation and Wishlist Cards

This document outlines the detailed plan to bring the "Copy Address" and "Open in Google Maps" action buttons from `EventCard.tsx` into `AccommodationCard.tsx` and `WishlistItemCard.tsx`.

---

## 1. Scope & Objective

### Objective
Provide users with quick actions to:
1. **Copy Address**: Copy the address of an accommodation or wishlist item to the clipboard with visual toast feedback (`toast.info("Copied!")`).
2. **Open in Google Maps**: Open Google Maps in a new tab (`target="_blank" rel="noreferrer"`) with a pre-populated search query containing the item's name and address.

### Target Files
- [AccommodationCard.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/accommodations/components/AccommodationCard.tsx)
- [WishlistItemCard.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/wishlist/components/WishlistItemCard.tsx)
- *(Optional refactor target)* [EventCard.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/events/components/EventCard.tsx)

---

## 2. Analysis of Existing Reference (`EventCard.tsx`)

In `EventCard.tsx` (lines 82–103), the address and action buttons are currently rendered as follows:

```tsx
<div className="flex gap-2 items-center mb-2">
  <p className="text-sm text-text-secondary">{eventData.address}</p>
  <button
    title="Copy Address"
    className="btn p-1 hover:bg-text-primary/10 rounded transition-colors text-text-primary"
    onClick={() => {
      navigator.clipboard.writeText(eventData.address);
      toast.info("Copied!");
    }}
  >
    <Copy size={12} />
  </button>
  <a
    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.name)},${encodeURIComponent(event.address)}`}
    target="_blank"
    rel="noreferrer"
    className="btn p-1 hover:bg-brand-primary/10 rounded transition-colors text-brand-primary"
    title="Open in Google Maps"
  >
    <ExternalLink size={12} />
  </a>
</div>
```

---

## 3. Implementation Details

### Approach A: Direct Inline Integration (Recommended for Minimal Footprint)

#### 1. AccommodationCard.tsx
- **Imports**: Add `Copy` and `ExternalLink` from `lucide-react`. Note: `toast` is already imported from `"sonner"`.
- **Location**: Next to `<span>{accommodation.address}</span>` in the `MapPin` flex container.
- **UI Code Structure**:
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

#### 2. WishlistItemCard.tsx
- **Imports**: Add `Copy` and `ExternalLink` from `lucide-react`. Note: `toast` is already imported from `"sonner"`.
- **Location**: Inside the `{item.address && (...)}` block in `WishlistItemView`.
- **UI Code Structure**:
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

### Approach B: Shared Reusable `AddressActions` Component

Alternatively, extract the address buttons into a reusable component: `src/components/AddressActions.tsx`.

#### Props Signature:
```tsx
interface AddressActionsProps {
  address: string;
  name?: string;
  iconSize?: number;
  className?: string;
}
```

#### Benefits:
- Ensures uniform behavior, toast notifications, and URL formatting across `EventCard`, `AccommodationCard`, and `WishlistItemCard`.
- DRYs up clipboard and Google Maps URL building.

---

## 4. Verification Plan

### Automated Tests / Type Checking
- Run `npm run lint` in `event-planner-app-frontend` to verify TypeScript strict mode compliance and lint rules.
- Run `npm run build` in `event-planner-app-frontend` to confirm clean compilation.

### Manual Verification
1. **Accommodation Card**:
   - Check an accommodation card with an address.
   - Click "Copy Address" -> Verify toast notification ("Copied!") and clipboard content.
   - Click "Open in Google Maps" -> Verify new browser tab opens with Google Maps query containing name and address.
2. **Wishlist Card**:
   - Check a wishlist item card with an address.
   - Verify "Copy Address" and "Open in Google Maps" buttons scale cleanly in the compact layout (`size={10}`).
   - Verify clipboard copy and Google Maps link behavior.
   - Check a wishlist item *without* an address to ensure no broken layout or console errors.

---

## 5. Open Questions for User Approval

1. **Implementation Preference**: Do you prefer **Approach A** (inline additions directly in `AccommodationCard` and `WishlistItemCard`) or **Approach B** (creating a shared `AddressActions` component and refactoring `EventCard`, `AccommodationCard`, and `WishlistItemCard`)? Approach B
2. **Wishlist Items Without Address**: For wishlist items where `address` is empty/undefined, should we:
   - Hide both Copy and Google Maps buttons (Default / Recommended)?
   - Show Google Maps button searching by item name only?
  Hide buttons
3. **Toast Notification Text**: Keep `toast.info("Copied!")` (matches `EventCard.tsx`) or use `toast.success("Address copied to clipboard!")`?
  Use toast.info
