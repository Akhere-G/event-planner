export default function BudgetSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading budget"
      className="card flex flex-col"
    >
      <span className="skeleton h-7.5 w-45" />
      <span className="skeleton mt-3 h-2 rounded-full" />
      <span className="skeleton mt-2 h-3 w-30" />
      <ul className="mt-4 divide-y divide-surface-border">
        {[0, 1, 2].map((row) => (
          <li key={row} className="flex items-center gap-3.5 py-3.5">
            <span className="skeleton h-3 w-11" />
            <span className="flex flex-1 flex-col gap-1.5">
              <span className="skeleton h-3.5 w-1/2" />
              <span className="skeleton h-3 w-1/3" />
            </span>
            <span className="skeleton h-3.5 w-15" />
          </li>
        ))}
      </ul>
    </div>
  );
}
