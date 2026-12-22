"use client";

export function PrintButton({ disabled = false }: { disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={() => window.print()} className="btn btn-primary">
      Print or save as PDF
    </button>
  );
}
