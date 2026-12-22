"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { request } from "@/lib/request";

export function MarkRead() {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  return (
    <button
      type="button"
      disabled={state === "busy"}
      onClick={async () => {
        setState("busy");
        const result = await request("/api/notifications", { method: "PATCH" });
        setState(result.ok ? "idle" : "failed");
        if (result.ok) router.refresh();
      }}
      className="btn btn-secondary"
    >
      {state === "failed" ? "Try again" : "Mark all as read"}
    </button>
  );
}
