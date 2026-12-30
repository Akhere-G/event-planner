# Engineering Specification: Export Trip to Word Document

This document is the implementation-ready technical specification for the **Export to Word (.docx)** feature in TripTrack. It translates [_plans/export_to_doc.md](file:///Users/Akhere/Documents/React%20projects/event-planner-app/_plans/export_to_doc.md) into concrete contracts, function signatures, document structure rules, and step-by-step build instructions.

**Resolved product decisions (from plan review):**

| Question | Decision |
| --- | --- |
| Include travellers / attendees? | **No** — document focuses on itinerary content only |
| Include Google Maps links per event? | **Yes** — clickable hyperlinks using the same URL pattern as `EventCard` |
| Backend export endpoint? | **No (v1)** — client-side generation only |

---

## 1. Architecture Overview

### Scope boundary

| Layer | Changes |
| --- | --- |
| Backend (`event-planner-app-backend/`) | **None** |
| Frontend (`event-planner-app-frontend/`) | New dependency, util function, one UI button |
| Database / migrations | **None** |
| RTK Query / API slice | **None** |

### Data flow

```
TripSummary (trip prop)
    │
    ▼ onClick
exportToDoc(trip: Trip)
    │
    ├─ makeDays(trip.events, trip.startDate, trip.endDate)
    ├─ sort events per day by startAt
    ├─ build docx Paragraph[] (Document)
    ├─ Packer.toBlob(doc) → Blob
    ├─ createObjectURL → <a download> trigger
    └─ toast.success / toast.error
```

All required data is already present on the `Trip` object loaded by `useGetTripQuery` before `TripSummary` renders. No network request is made at export time.

---

## 2. Dependency Specification

### Package to install

| Package | Purpose | Install location |
| --- | --- | --- |
| `docx` | Build `.docx` (Office Open XML) in the browser | `event-planner-app-frontend/` |

```bash
cd event-planner-app-frontend && npm install docx
```

### Imports used from `docx`

```typescript
import {
  Document,
  ExternalHyperlink,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
} from "docx";
```

### Existing dependencies reused (no new installs)

| Package | Usage |
| --- | --- |
| `date-fns` | `format`, `parseISO` for day headings and event times |
| `sonner` | Success / error toasts |

---

## 3. Input Data Contract

### `Trip` (from `src/features/trips/types.ts`)

```typescript
interface Trip {
  id: number;
  name: string;
  destination: string;
  description?: string;
  startDate: string;   // ISO date string
  endDate: string;     // ISO date string
  events: Event[];
  userMemberships: User[];  // NOT used in v1 export
  // ...other fields ignored by export
}
```

### `Event` (from `src/features/events/types.ts`)

```typescript
interface Event {
  id: number;
  name: string;
  address: string;
  latitude: number;
  longitude: number;   // NOT rendered in v1; used only if map URL builder extended later
  description?: string;
  startAt: string;     // ISO datetime string
  endAt: string;       // ISO datetime string
  category: string;
}
```

### Day grouping

Reuse `makeDays(events, startDate, endDate)` from `src/features/events/utils.ts`. Output shape:

```typescript
type Day = {
  date: string;      // "yyyy-MM-dd"
  events: Event[];
  day: number;       // 1-indexed day number within trip
  show: boolean;
};
```

---

## 4. Document Output Specification

### File properties

| Property | Value |
| --- | --- |
| MIME type (Blob) | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` (set implicitly by `Packer.toBlob`) |
| File extension | `.docx` |
| Filename | `` `${trip.name.replace(/\s+/g, "_")}.docx` `` |

### Document structure

```
┌─────────────────────────────────────────┐
│ [H1] {trip.name}                        │
│ Destination: {trip.destination}         │
│ Dates: {formatDateRange(...)}           │
│ {trip.description}          ← if truthy │
├─────────────────────────────────────────┤
│ [H2] Day {n} — {EEE d MMM}              │  ← repeated per day
│   {time}  {event.name}      ← bold name │
│   Location: {event.address}             │
│   Open in Maps            ← hyperlink   │
│   Category: {category}      ← if set    │
│   Notes: {description}      ← if set    │
│   (blank line spacer)                   │
│   ...next event...                      │
│   "No activities planned."  ← empty day │
└─────────────────────────────────────────┘
```

### Formatting rules

| Element | Rule | Example |
| --- | --- | --- |
| Trip title | `HeadingLevel.HEADING_1` | `Paris Spring Break` |
| Trip metadata | Plain `Paragraph` + `TextRun` | `Destination: Paris, France` |
| Trip description | Omitted entirely when `!trip.description` | — |
| Day heading | `HeadingLevel.HEADING_2`, format `` `Day ${day.day} — ${format(parseISO(day.date), "EEE d MMM")}` `` | `Day 1 — Wed 12 Mar` |
| Event time range | `format(parseISO(startAt), "p")` + ` – ` + `format(parseISO(endAt), "p")` | `9:00 AM – 11:00 AM` |
| Event name | `TextRun` with `bold: true`, on same line as time | `9:00 AM – 11:00 AM  **Louvre Museum**` |
| Location line | Prefix `Location: ` + `event.address` | `Location: Rue de Rivoli, 75001 Paris` |
| Map link | `ExternalHyperlink` with `style: "Hyperlink"` on `TextRun` | See §4.1 |
| Category line | Rendered only when `event.category` is non-empty | `Category: Sightseeing` |
| Notes line | Rendered only when `event.description` is non-empty | `Notes: Buy tickets online` |
| Empty day | Single line: `No activities planned.` | — |
| Event ordering | Sort ascending by `new Date(startAt).getTime()` within each day | — |
| Spacer | Empty `Paragraph` after each event block | — |

### 4.1 Google Maps hyperlink specification

Match the URL builder in [EventCard.tsx](file:///Users/Akhere/Documents/React%20projects/event-planner-app/event-planner-app-frontend/src/features/events/components/EventCard.tsx) (line 92):

```typescript
function buildGoogleMapsUrl(event: Event): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.name)},${encodeURIComponent(event.address)}`;
}
```

Render as a dedicated paragraph below the location line:

```typescript
new Paragraph({
  children: [
    new ExternalHyperlink({
      link: buildGoogleMapsUrl(event),
      children: [
        new TextRun({
          text: "Open in Maps",
          style: "Hyperlink",
        }),
      ],
    }),
  ],
}),
```

**Display text:** `"Open in Maps"` (fixed label, not the raw URL).

### 4.2 Explicitly excluded from document (v1)

- `trip.userMemberships` / traveller list
- Wishlist items, AI tips, route legs
- Event `latitude` / `longitude` as raw coordinates
- In-app theme colours or branding assets

---

## 5. Function API Specification

**File:** `event-planner-app-frontend/src/features/trips/utils.ts`

### 5.1 Public export

```typescript
export async function exportToDoc(trip: Trip): Promise<void>
```

| Aspect | Specification |
| --- | --- |
| Parameters | Full `Trip` object |
| Return | `void` (side effects: download + toast) |
| Errors | Catch all errors; `toast.error("Could not export.")`; no rethrow |
| Success | `toast.success("Itinerary exported!")` after download trigger |

### 5.2 Private helpers (same file)

Keep helpers file-local unless testing demands extraction.

```typescript
function buildGoogleMapsUrl(event: Event): string

function sortEventsByStart(events: Event[]): Event[]
// Returns new sorted array; does not mutate input

function buildTripHeaderParagraphs(trip: Trip): Paragraph[]

function buildDayParagraphs(day: Day): Paragraph[]

function buildEventParagraphs(event: Event): Paragraph[]

function downloadBlob(blob: Blob, filename: string): void
// Mirrors calendar export: createObjectURL → <a download> → cleanup
```

### 5.3 Reference implementation skeleton

```typescript
import {
  Document,
  ExternalHyperlink,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
} from "docx";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import type { Trip } from "./types";
import type { Event } from "../events/types";
import type { Day } from "../events/types";
import { makeDays } from "../events/utils";
import { formatDateRange } from "../../utils/dateFormattors";

function buildGoogleMapsUrl(event: Event): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.name)},${encodeURIComponent(event.address)}`;
}

function sortEventsByStart(events: Event[]): Event[] {
  return [...events].sort(
    (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
  );
}

function buildTripHeaderParagraphs(trip: Trip): Paragraph[] {
  const paragraphs: Paragraph[] = [
    new Paragraph({ text: trip.name, heading: HeadingLevel.HEADING_1 }),
    new Paragraph({
      children: [new TextRun(`Destination: ${trip.destination}`)],
    }),
    new Paragraph({
      children: [
        new TextRun(`Dates: ${formatDateRange(trip.startDate, trip.endDate)}`),
      ],
    }),
  ];
  if (trip.description) {
    paragraphs.push(
      new Paragraph({ children: [new TextRun(trip.description)] }),
    );
  }
  return paragraphs;
}

function buildEventParagraphs(event: Event): Paragraph[] {
  const time = `${format(parseISO(event.startAt), "p")} – ${format(parseISO(event.endAt), "p")}`;
  const paragraphs: Paragraph[] = [
    new Paragraph({
      children: [
        new TextRun({ text: `${time}  ` }),
        new TextRun({ text: event.name, bold: true }),
      ],
    }),
    new Paragraph({
      children: [new TextRun(`Location: ${event.address}`)],
    }),
    new Paragraph({
      children: [
        new ExternalHyperlink({
          link: buildGoogleMapsUrl(event),
          children: [
            new TextRun({ text: "Open in Maps", style: "Hyperlink" }),
          ],
        }),
      ],
    }),
  ];
  if (event.category) {
    paragraphs.push(
      new Paragraph({
        children: [new TextRun(`Category: ${event.category}`)],
      }),
    );
  }
  if (event.description) {
    paragraphs.push(
      new Paragraph({
        children: [new TextRun(`Notes: ${event.description}`)],
      }),
    );
  }
  paragraphs.push(new Paragraph({ text: "" }));
  return paragraphs;
}

function buildDayParagraphs(day: Day): Paragraph[] {
  const dayLabel = format(parseISO(day.date), "EEE d MMM");
  const paragraphs: Paragraph[] = [
    new Paragraph({
      text: `Day ${day.day} — ${dayLabel}`,
      heading: HeadingLevel.HEADING_2,
    }),
  ];
  const sorted = sortEventsByStart(day.events);
  if (sorted.length === 0) {
    paragraphs.push(
      new Paragraph({ children: [new TextRun("No activities planned.")] }),
    );
    return paragraphs;
  }
  for (const event of sorted) {
    paragraphs.push(...buildEventParagraphs(event));
  }
  return paragraphs;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

export async function exportToDoc(trip: Trip): Promise<void> {
  try {
    const days = makeDays(trip.events, trip.startDate, trip.endDate);
    const children: Paragraph[] = [
      ...buildTripHeaderParagraphs(trip),
      ...days.flatMap(buildDayParagraphs),
    ];
    const doc = new Document({ sections: [{ children }] });
    const blob = await Packer.toBlob(doc);
    const filename = `${trip.name.replace(/\s+/g, "_")}.docx`;
    downloadBlob(blob, filename);
    toast.success("Itinerary exported!");
  } catch {
    toast.error("Could not export.");
  }
}
```

> **Note:** `exportToCalendar` remains synchronous; `exportToDoc` is `async` because `Packer.toBlob` returns a `Promise`. The UI handler does not need to `await` unless loading state is added later.

---

## 6. UI Integration Specification

**File:** `event-planner-app-frontend/src/features/trips/components/TripSummary.tsx`

### Import changes

```typescript
import { Calendar, FileText, MoreVertical, /* ...existing */ } from "lucide-react";
import { exportToCalendar, exportToDoc } from "../utils";
```

### New menu item

Insert immediately after the **Export to calendar** button (currently lines 110–119), before the admin-gated **Edit** button:

```tsx
<button
  onClick={() => exportToDoc(trip)}
  className="btn-menu text-left flex gap-2 items-center"
>
  <FileText size={16} />
  Export to Word
</button>
```

### Access control

| Control | Rule |
| --- | --- |
| Visibility | All trip members (same as calendar export) |
| `disabled` prop | Not required (no async loading state in v1) |
| Role gate | None — not wrapped in `isAdmin(trip.role)` |

### Toast messages

| Event | Message | Library |
| --- | --- | --- |
| Success | `"Itinerary exported!"` | `sonner` |
| Failure | `"Could not export."` | `sonner` |

Calendar export uses `"Calendar exported!"` — Word export uses distinct copy to avoid ambiguity.

---

## 7. File Manifest

| File | Action |
| --- | --- |
| `event-planner-app-frontend/package.json` | Add `docx` to `dependencies` |
| `event-planner-app-frontend/package-lock.json` | Updated by `npm install` |
| `event-planner-app-frontend/src/features/trips/utils.ts` | Add helpers + `exportToDoc` |
| `event-planner-app-frontend/src/features/trips/components/TripSummary.tsx` | Add button + imports |

### Out of scope (v1)

| File | Reason |
| --- | --- |
| `About.tsx`, `README.md` | Marketing copy — optional follow-up |
| Backend routes / services | Frontend-only per product decision |
| New RTK Query endpoints | Data already on client |

---

## 8. Edge Cases & Error Handling

### 1. Trip with zero events

`makeDays` still returns one entry per calendar day between `startDate` and `endDate`. Each day renders `No activities planned.` Document is valid and downloadable.

### 2. Single-day trip

One `Heading 2` section. Behaviour is correct without special casing.

### 3. Events outside trip date range

`makeDays` only assigns events whose `startAt` date falls on a day in the lookup. Events on dates outside the trip window are **silently omitted** (matches List view behaviour). No extra handling required.

### 4. Missing optional fields

| Field | Behaviour |
| --- | --- |
| `trip.description` | Skip paragraph |
| `event.description` | Skip `Notes:` line |
| `event.category` | Skip `Category:` line |
| `event.address` | Still render `Location: ` with empty or partial value |

### 5. Filename edge cases

Current sanitization replaces whitespace with `_` only. Characters like `/`, `:`, `\` in trip names may produce OS-invalid filenames on some platforms.

**v1 behaviour:** Match calendar export sanitization for consistency.

**Future improvement:** Strip or replace filesystem-unsafe characters: `` filename.replace(/[/\\?%*:|"<>]/g, "_") ``

### 6. `Packer.toBlob` failure

Wrapped in `try/catch`. User sees error toast; no uncaught promise rejection.

### 7. Very large itineraries

No pagination or chunking in v1. `docx` handles typical trip sizes (≤30 days, ≤20 events/day) without issue. No server memory concerns since generation is client-side.

### 8. Hyperlink compatibility

`ExternalHyperlink` renders as clickable in Microsoft Word, Google Docs (import), and Apple Pages. Raw URL is not shown — only `"Open in Maps"` label.

---

## 9. Implementation Steps

Execute in order:

1. **Install dependency**
   ```bash
   cd event-planner-app-frontend && npm install docx
   ```

2. **Implement `exportToDoc` and helpers** in `src/features/trips/utils.ts`
   - Add imports from `docx`, `date-fns`, event utils
   - Implement helpers per §5.2
   - Export `exportToDoc` per §5.1
   - Keep `exportToCalendar` unchanged

3. **Wire UI** in `TripSummary.tsx`
   - Add `FileText` icon import
   - Import `exportToDoc`
   - Insert menu button below calendar export

4. **Lint**
   ```bash
   cd event-planner-app-frontend && npm run lint
   ```

5. **Manual QA** per §10

---

## 10. Testing Specification

### Manual test matrix

| # | Scenario | Expected result |
| --- | --- | --- |
| 1 | Multi-day trip, 2+ events/day | Days in order; events chronological per day |
| 2 | Trip with zero events | Header + all days with `No activities planned.` |
| 3 | Trip without `description` | No empty description paragraph |
| 4 | Event with `category` + `description` | Both lines present |
| 5 | Event with map link | `Open in Maps` hyperlink opens correct Google Maps URL |
| 6 | Single-day trip | One day section |
| 7 | Long trip name with spaces | Filename uses underscores |
| 8 | Open in Word / Google Docs / Pages | Readable headings, bold names, clickable links |

### Regression checks

- [ ] **Export to calendar** still works unchanged
- [ ] Trip settings menu still opens/closes correctly
- [ ] No TypeScript errors (`npm run build`)

### Automated tests (optional, not required v1)

If added later, extract `buildTripHeaderParagraphs`, `buildDayParagraphs`, and `buildGoogleMapsUrl` into a testable module and assert:

- Header paragraph count with/without description
- Empty day produces exactly one `"No activities planned."` paragraph
- `buildGoogleMapsUrl` matches `EventCard` URL for the same event input

---

## 11. Acceptance Criteria

Feature is complete when:

1. **Export to Word** appears in the `TripSummary` dropdown for all trip members
2. Clicking it downloads a `.docx` file named from the trip title
3. Document contains trip header (name, destination, dates, optional description)
4. Document contains one section per trip day matching the List view
5. Each activity shows time range, name, location, and a clickable **Open in Maps** link
6. Optional category and notes lines appear when data is present
7. Empty days show `No activities planned.`
8. Success and error toasts match §6
9. No backend or database changes were introduced
