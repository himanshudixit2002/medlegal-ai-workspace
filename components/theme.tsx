"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "./icons";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export function ThemeButton({ asMenuItem = false }: { asMenuItem?: boolean }) {
  const theme = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme,
    () => "light",
  );
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className={asMenuItem ? "menu-item" : "icon-btn"}
      aria-label={asMenuItem ? undefined : `Switch to ${next} mode`}
      onClick={() => {
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem("theme", next);
        } catch {
          // Private browsing can block storage. The choice then lasts until the page reloads.
        }
      }}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} />
      {asMenuItem && `Switch to ${next} mode`}
    </button>
  );
}
