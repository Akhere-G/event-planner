import type { Event } from "../types";
import EventCard from "./EventCard";
import { StateGate } from "../../../components";
import { useEffect } from "react";
import { useSelector } from "react-redux";
import type { RootState } from "../../../store";

export default function EventList({ events }: { events: Event[] }) {
  const selectedEvent = useSelector(
    (state: RootState) => state.map.selectedEvent,
  );

  useEffect(() => {
    if (!selectedEvent) return;
    if (!events.some((event) => event.id === selectedEvent.id)) return;

    const frame = requestAnimationFrame(() => {
      document
        .getElementById(`event-card-${selectedEvent.id}`)
        ?.scrollIntoView({
          behavior: "smooth",
          block: "end",
        });
    });

    return () => cancelAnimationFrame(frame);
  }, [events, selectedEvent]);

  return (
    <StateGate
      emptyStateProps={{
        isEmpty: events.length === 0,
        height: 50,
        message: "Nothing planned yet.",
      }}
    >
      {/* The line runs down the middle of the gap between the time column and the cards;
          each separator starts after it so it doesn't cross the line. */}
      <ol className="relative mb-4 flex flex-col before:absolute before:top-4 before:bottom-4 before:left-[57px] before:w-0.5 before:bg-surface-border">
        {events.map((event, i) => (
          <li
            key={event.id}
            id={`event-card-${event.id}`}
            className="relative py-1 not-last:after:absolute not-last:after:right-0 not-last:after:bottom-0 not-last:after:left-17 not-last:after:h-px not-last:after:bg-surface-border"
          >
            <EventCard event={event} next={events[i + 1]} />
          </li>
        ))}
      </ol>
    </StateGate>
  );
}
