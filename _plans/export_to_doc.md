# TripTrack Feature Plan: Export Trip to Word Document

This document outlines the architecture, document structure, and implementation steps for an **Export to Word (.docx)** feature. Users will download a printable itinerary from the trip settings dropdown in [TripSummary.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/trips/components/TripSummary.tsx), alongside the existing calendar export.

---

## 1. Goals & Scope

### What the user gets

A downloadable `.docx` file containing:

- **Trip header:** name, destination, date range, optional description
- **Day-by-day itinerary:** one section per trip day (matching the List view)
- **Per activity:** activity name, start/end time, and location (address)
- **Secondary details (optional but recommended):** category tag and event notes/description when present

### Out of scope (v1)

- Wishlist items, AI tips, map screenshots, or travel routes between events
- Server-side generation or a new REST endpoint
- PDF export (can be a follow-up; Word is the primary deliverable)
- Brand/theme styling that mirrors the in-app skin (Word uses fixed document styles)

---

## 2. Recommended Architecture: Client-Side Export

Mirror the existing **Export to calendar** pattern in [utils.ts](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/trips/utils.ts):

| Concern | Calendar export (today) | Word export (proposed) |
| --- | --- | --- |
| Data source | `trip.events` already on the client | Same — no extra API call |
| Generation | `ics` → Blob → `<a download>` | `docx` → Blob → `<a download>` |
| Backend | None | None |
| Feedback | `sonner` toast | `sonner` toast |

**Why frontend-only**

- Trip data is fully loaded when `TripSummary` renders (`Trip` includes `events`, `startDate`, `endDate`, etc.)
- Keeps parity with calendar export (single click, instant download, works offline once trip is loaded)
- Avoids adding `python-docx` and file-streaming logic to Flask
- No auth/session concerns beyond what the user already has to view the trip

---

## 3. User Experience & UI Integration

### Entry point

Add a new menu item in the `TripSummary` settings dropdown, directly below **Export to calendar** (lines 110–119):

```tsx
<button
  onClick={() => exportToDoc(trip)}
  className="btn-menu text-left flex gap-2 items-center"
>
  <FileText size={16} />
  Export to Word
</button>
```

- **Icon:** `FileText` from `lucide-react` (distinct from the `Calendar` icon used for ICS export)
- **Handler:** pass the full `trip` object so the util has name, dates, destination, description, and events
- **Availability:** same as calendar export — visible to all trip members (not admin-gated)

### User flow

1. User opens trip → clicks ⋮ menu on `TripSummary`
2. Clicks **Export to Word**
3. Browser downloads `{Trip_Name}.docx`
4. Toast: `"Itinerary exported!"` (or error toast on failure)

### Empty-state behaviour

- Trips with **no events:** still export a valid document with header + day headings and a line such as *"No activities planned."* under each day (or only under days that are empty)
- **Zero-byte / failed generation:** show `toast.error("Could not export.")` — same pattern as calendar export

---

## 4. Document Content & Layout

### Reuse existing day grouping

Use `makeDays()` from [events/utils.ts](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/events/utils.ts) — the same helper that powers [DayList.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/events/components/DayList.tsx):

```ts
makeDays(trip.events, trip.startDate, trip.endDate)
```

This ensures the Word doc day boundaries match what users see in the List tab.

### Sort events chronologically

`makeDays` does not sort events within a day. Before writing each day's activities, sort by `startAt`:

```ts
events.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
```

### Proposed document outline

```
[Trip Name]                          ← Heading 1

Destination: Paris, France
Dates: 12/03 - 18/03
Description: Family spring break…    ← omit section if blank

────────────────────────────────────

Day 1 — Wed 12 Mar                   ← Heading 2 (use formatDateRelative or format)

  09:00 – 11:00  Louvre Museum       ← bold activity name
  Location: Rue de Rivoli, 75001…
  Category: Sightseeing              ← optional
  Notes: Buy tickets online          ← optional, if description set

  12:30 – 14:00  Lunch at Café…
  Location: …

Day 2 — Thu 13 Mar
  …
```

### Date/time formatting

Reuse `date-fns` (already a dependency) for consistency with [EventCard.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/events/components/EventCard.tsx):

| Field | Format | Example |
| --- | --- | --- |
| Trip date range | `formatDateRange(startDate, endDate)` | `12/03 - 18/03` |
| Day heading | `format(parseISO(date), "EEE d MMM")` | `Wed 12 Mar` |
| Event time | `format(start, "p")` – `format(end, "p")` | `9:00 AM – 11:00 AM` |

### Filename

Sanitize trip name the same way as calendar export:

```ts
`${trip.name.replace(/\s+/g, "_")}.docx`
```

---

## 5. Technical Implementation

### New dependency

Add the [`docx`](https://www.npmjs.com/package/docx) package to the frontend:

```bash
cd event-planner-app-frontend && npm install docx
```

`docx` builds Office Open XML in the browser via `Packer.toBlob()`. No Vite polyfill issues are expected for this use case.

### New export function

**File:** `event-planner-app-frontend/src/features/trips/utils.ts`

Add `exportToDoc(trip: Trip): Promise<void>` alongside `exportToCalendar`:

```ts
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
} from "docx";
import { format, parseISO } from "date-fns";
import type { Trip } from "./types";
import { makeDays } from "../events/utils";
import { formatDateRange } from "../../utils/dateFormattors";
import { toast } from "sonner";

export async function exportToDoc(trip: Trip) {
  try {
    const days = makeDays(trip.events, trip.startDate, trip.endDate);
    const children: Paragraph[] = [];

    // Title
    children.push(
      new Paragraph({ text: trip.name, heading: HeadingLevel.HEADING_1 }),
    );

    // Metadata
    children.push(new Paragraph({ children: [new TextRun(`Destination: ${trip.destination}`)] }));
    children.push(new Paragraph({ children: [new TextRun(`Dates: ${formatDateRange(trip.startDate, trip.endDate)}`)] }));
    if (trip.description) {
      children.push(new Paragraph({ children: [new TextRun(trip.description)] }));
    }

    // Days
    for (const day of days) {
      const dayLabel = format(parseISO(day.date), "EEE d MMM");
      children.push(
        new Paragraph({
          text: `Day ${day.day} — ${dayLabel}`,
          heading: HeadingLevel.HEADING_2,
        }),
      );

      const sorted = [...day.events].sort(
        (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
      );

      if (sorted.length === 0) {
        children.push(new Paragraph({ children: [new TextRun("No activities planned.")] }));
        continue;
      }

      for (const event of sorted) {
        const time = `${format(parseISO(event.startAt), "p")} – ${format(parseISO(event.endAt), "p")}`;
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${time}  ` }),
              new TextRun({ text: event.name, bold: true }),
            ],
          }),
        );
        children.push(
          new Paragraph({ children: [new TextRun(`Location: ${event.address}`)] }),
        );
        if (event.category) {
          children.push(
            new Paragraph({ children: [new TextRun(`Category: ${event.category}`)] }),
          );
        }
        if (event.description) {
          children.push(
            new Paragraph({ children: [new TextRun(`Notes: ${event.description}`)] }),
          );
        }
        children.push(new Paragraph({ text: "" })); // spacer
      }
    }

    const doc = new Document({ sections: [{ children }] });
    const blob = await Packer.toBlob(doc);

    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${trip.name.replace(/\s+/g, "_")}.docx`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    toast.success("Itinerary exported!");
  } catch {
    toast.error("Could not export.");
  }
}
```

> The snippet above is illustrative — extract paragraph-building into small helpers only if the function grows unwieldy. Keep the diff minimal per project conventions.

### UI wiring

**File:** `event-planner-app-frontend/src/features/trips/components/TripSummary.tsx`

1. Import `FileText` from `lucide-react`
2. Import `exportToDoc` from `../utils`
3. Add the menu button after the calendar export button

---

## 6. Files to Touch

| File | Change |
| --- | --- |
| `event-planner-app-frontend/package.json` | Add `docx` dependency |
| `event-planner-app-frontend/src/features/trips/utils.ts` | Add `exportToDoc` |
| `event-planner-app-frontend/src/features/trips/components/TripSummary.tsx` | Add dropdown button + imports |

### Optional follow-ups (not required for v1)

| File | Change |
| --- | --- |
| `event-planner-app-frontend/src/pages/About.tsx` | Add marketing bullet for Word export next to Calendar Export |
| `README.md` | Mention Word export in feature list |

---

## 7. Testing Checklist

### Manual

- [ ] Trip with multiple days and several events per day → doc lists days in order, events chronologically
- [ ] Trip with zero events → doc downloads with header and empty-day messaging
- [ ] Trip with missing `description` → no blank description block
- [ ] Event with `description` and `category` → both appear in output
- [ ] Long trip name / special characters → filename is safe, content renders correctly
- [ ] Open `.docx` in Microsoft Word, Google Docs, and Apple Pages → readable layout
- [ ] Error path (e.g. temporarily break `Packer.toBlob`) → error toast, no crash

### Automated (optional)

A unit test on a pure `buildDocSections(trip)` helper (if extracted) asserting paragraph count and day headings would be sufficient. Not required unless the team wants regression coverage for export formatting.

---

## 8. Implementation Order

1. **Install `docx`** in the frontend
2. **Implement `exportToDoc`** in `trips/utils.ts`, reusing `makeDays` and `formatDateRange`
3. **Wire the menu button** in `TripSummary.tsx`
4. **Manual QA** across empty, single-day, and multi-day trips
5. **(Optional)** Update About page / README marketing copy

Estimated effort: **~2–4 hours** for a focused implementation without marketing updates.

---

## 9. Open Questions for Review

> [!IMPORTANT]
> **Q1: Include travellers / attendees in the document?**
> Calendar export attaches all `userMemberships` as ICS attendees. Should the Word doc list trip members (e.g. a "Travellers" line under the header)? No
>
> - *Option A (Recommended for v1):* Omit — focus on activities, timing, and location as requested
> [!NOTE]
> **Q2: Include destination coordinates or map links?**
> Events have `latitude` / `longitude` and the UI links to Google Maps. Should the Word doc include clickable map URLs? Yes
> - *Option B:* Append a Google Maps search URL per event (hyperlinked in Word)
> [!TIP]
> **Q3: Backend export later?**
> If file size, branding, or server-side templates become requirements, a future `GET /api/itineraries/<id>/export/docx` endpoint using `python-docx` could replace the client implementation. The document structure defined in §4 would transfer directly. For now, focus on just frontend file export.
