export default function PackingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading packing list">
      <span className="skeleton block h-1.5 rounded-full" />
      {[0, 1].map((group) => (
        <section key={group} className="mt-5">
          <span className="skeleton block h-3 w-22" />
          {[50, 65, 40].map((width) => (
            <div key={width} className="flex items-center gap-3.5 py-3.5">
              <span className="skeleton size-5" />
              <span className="skeleton h-3.5" style={{ width: `${width}%` }} />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
