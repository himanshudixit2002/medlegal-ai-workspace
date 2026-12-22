"use client";

export default function PortalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="max-w-md py-12">
      <h1 className="text-2xl font-bold">This page didn&apos;t load</h1>
      <p className="mt-2 text-muted">
        The database may be unreachable, or supabase/schema.sql may not have been run yet. The server log has the
        details.
      </p>
      <button type="button" onClick={reset} className="btn btn-primary mt-6">
        Try again
      </button>
    </div>
  );
}
