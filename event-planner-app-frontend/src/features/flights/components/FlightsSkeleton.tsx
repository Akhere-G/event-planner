export default function FlightsSkeleton() {
  return (
    <ol
      aria-busy="true"
      aria-label="Loading flights"
      className="divide-y divide-surface-border"
    >
      {[0, 1].map((row) => (
        <li key={row} className="flex flex-col gap-3 py-4">
          <div className="flex items-center gap-2.5">
            <span className="skeleton size-8 rounded-lg" />
            <div className="flex flex-col gap-1.5">
              <span className="skeleton h-3.5 w-22" />
              <span className="skeleton h-3 w-40" />
            </div>
          </div>
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4">
            <span className="skeleton h-6 w-15" />
            <span className="skeleton h-0.5" />
            <span className="skeleton h-6 w-15" />
          </div>
          <span className="skeleton h-3 w-55" />
        </li>
      ))}
    </ol>
  );
}
