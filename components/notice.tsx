const TONES = {
  error: "border-red-300 bg-red-50 text-red-900",
  warning: "border-amber-400 bg-amber-50 text-amber-950",
  success: "border-emerald-300 bg-emerald-50 text-emerald-900",
};

export function Notice({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) {
  return (
    <div
      role={tone === "success" ? "status" : "alert"}
      className={`rounded-md border px-4 py-3 text-sm whitespace-pre-line ${TONES[tone]}`}
    >
      {children}
    </div>
  );
}
