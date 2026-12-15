export default function AccommodationTimelineSkeleton() {
  return (
    <ol
      aria-busy="true"
      aria-label="Loading accommodation"
      className="relative flex flex-col gap-3.5 pl-21"
    >
      {[0, 1].map((row) => (
        <li
          key={row}
          className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_132px]"
        >
          <span className="skeleton absolute -left-19 top-3 h-3.5 w-11" />
          <div className="flex flex-col gap-2">
            <span className="skeleton h-4 w-7/12" />
            <span className="skeleton h-3 w-9/12" />
            <span className="skeleton mt-1 h-3 w-11/12" />
            <span className="skeleton h-3 w-7/12" />
          </div>
          <span className="skeleton hidden h-24 rounded-lg sm:block" />
        </li>
      ))}
    </ol>
  );
}
