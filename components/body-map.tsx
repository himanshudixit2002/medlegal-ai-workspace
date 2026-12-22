"use client";

import type { BodyRegion } from "@/lib/ai/schema";
import { REGION_LABELS } from "./claim-content";

export type RegionState = "new" | "pre_existing";

/** Shapes for a simple front view. Paired limbs share one region. */
const FRONT: Partial<Record<BodyRegion, React.ReactNode>> = {
  head: <ellipse cx="100" cy="32" rx="21" ry="26" />,
  neck: <rect x="90" y="59" width="20" height="15" rx="5" />,
  shoulder: (
    <>
      <ellipse cx="62" cy="88" rx="17" ry="13" />
      <ellipse cx="138" cy="88" rx="17" ry="13" />
    </>
  ),
  chest: <rect x="72" y="78" width="56" height="52" rx="12" />,
  abdomen: <rect x="75" y="133" width="50" height="42" rx="10" />,
  hip: <rect x="70" y="178" width="60" height="28" rx="12" />,
  arm: (
    <>
      <rect x="44" y="103" width="18" height="86" rx="9" />
      <rect x="138" y="103" width="18" height="86" rx="9" />
    </>
  ),
  hand: (
    <>
      <ellipse cx="51" cy="204" rx="11" ry="13" />
      <ellipse cx="149" cy="204" rx="11" ry="13" />
    </>
  ),
  leg: (
    <>
      <rect x="72" y="209" width="24" height="64" rx="11" />
      <rect x="104" y="209" width="24" height="64" rx="11" />
      <rect x="75" y="301" width="19" height="70" rx="9" />
      <rect x="106" y="301" width="19" height="70" rx="9" />
    </>
  ),
  knee: (
    <>
      <circle cx="84" cy="287" r="12" />
      <circle cx="116" cy="287" r="12" />
    </>
  ),
  foot: (
    <>
      <ellipse cx="81" cy="383" rx="15" ry="9" />
      <ellipse cx="119" cy="383" rx="15" ry="9" />
    </>
  ),
};

/** The back can't be seen from the front, so it gets its own small torso. */
const BACK = <rect x="196" y="92" width="52" height="100" rx="14" />;

const FILLS: Record<RegionState, string> = { new: "fill-(--color-chart-1)", pre_existing: "fill-(--color-chart-2)" };

export function BodyMap({
  regions,
  selected,
  onSelect,
}: {
  regions: Partial<Record<BodyRegion, RegionState>>;
  selected: BodyRegion | null;
  onSelect: (region: BodyRegion | null) => void;
}) {
  const draw = (region: BodyRegion, shape: React.ReactNode) => {
    const state = regions[region];
    if (!state) {
      return (
        <g key={region} className="fill-line">
          {shape}
        </g>
      );
    }
    const active = selected === region;
    return (
      <g
        key={region}
        role="button"
        tabIndex={0}
        aria-pressed={active}
        aria-label={`${REGION_LABELS[region]}: ${state === "new" ? "has a new diagnosis" : "existed before the incident"}`}
        onClick={() => onSelect(active ? null : region)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          onSelect(active ? null : region);
        }}
        className={`cursor-pointer hover:brightness-110 ${FILLS[state]} ${active ? "stroke-ink stroke-3" : ""}`}
      >
        {shape}
      </g>
    );
  };

  return (
    <figure>
      <svg viewBox="30 0 230 398" className="mx-auto h-96 max-w-full">
        {Object.entries(FRONT).map(([region, shape]) => draw(region as BodyRegion, shape))}
        {draw("back", BACK)}
        <text x="222" y="84" textAnchor="middle" className="fill-muted text-[11px]">
          Back
        </text>
      </svg>
      <figcaption className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-(--color-chart-1)" aria-hidden />
          New
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm bg-(--color-chart-2)" aria-hidden />
          Before the incident
        </span>
        <span className="w-full text-center text-muted">Shows the region, not left or right</span>
      </figcaption>
    </figure>
  );
}
