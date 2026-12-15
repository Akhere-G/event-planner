import { ExternalLink, Route } from "lucide-react";
import { setRoutes } from "../../maps/service/mapSlice";
import { useDispatch, useSelector } from "react-redux";
import type { Event } from "../types";
import { useState } from "react";
import { TravelModes } from "../../maps/constants";
import { usePostHog } from "@posthog/react";
import { useParams } from "react-router";
import { selectIsCompactView } from "../service/eventViewSlice";

export default function EventActions({ from, to }: { from: Event; to: Event }) {
  const tripId = Number(useParams()?.tripId);
  // Not read from google.maps: the Maps script may not have loaded yet.
  const [mode, setMode] = useState(
    TravelModes[0].value as google.maps.TravelMode,
  );
  const dispatch = useDispatch();
  const posthog = usePostHog();
  const isCompact = useSelector(selectIsCompactView);

  const mapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from.address)}&destination=${encodeURIComponent(to.address)}&travelmode=${mode.toLowerCase()}`;

  const handleGetDirections = () => {
    dispatch(setRoutes([{ from, to, mode }]));
    posthog?.capture("route_directions_viewed", {
      trip_id: tripId,
    });
  };

  return (
    <div
      className={`relative flex flex-wrap items-center gap-1 pl-17 text-sm text-text-secondary ${isCompact ? "py-0.5" : "py-2"}`}
    >
      <span
        aria-hidden
        className="absolute left-[55px] top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-surface-border"
      />
      <button
        type="button"
        onClick={handleGetDirections}
        className="btn-menu flex items-center gap-1.5 px-2 py-1 text-sm font-medium text-text-secondary"
      >
        <Route size={14} />
        Directions
      </button>
      <select
        aria-label="Travel mode"
        value={mode}
        className="w-auto rounded-md border border-surface-border bg-surface px-1.5 py-1 text-sm text-text-secondary"
        onChange={(e) => setMode(e.target.value as google.maps.TravelMode)}
      >
        {TravelModes.map((travelMode) => (
          <option key={travelMode.value} value={travelMode.value}>
            {travelMode.title}
          </option>
        ))}
      </select>
      <a
        href={mapsUrl}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-1 rounded-md px-2 py-1 text-sm no-underline! hover:bg-brand-primary/10"
      >
        <span className="sr-only sm:not-sr-only">Open in Maps</span>
        <ExternalLink size={14} />
      </a>
    </div>
  );
}
