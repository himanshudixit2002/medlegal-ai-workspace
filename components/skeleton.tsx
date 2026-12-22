/** Stands in for a page while it loads, in roughly the shape of what is coming. */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-6">
      <div className="skeleton h-8 w-48" />
      <div className="skeleton h-24" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="skeleton h-40" />
        <div className="skeleton h-40" />
      </div>
    </div>
  );
}
