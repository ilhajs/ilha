export const HIGHLIGHTS = [
  { label: "Virtual DOM", value: "None" },
  { label: "Compiler", value: "None" },
  { label: "Server + client", value: "One component" },
  { label: "Hydration", value: "Opt-in" },
] as const;

export const MENTAL_MODEL = [
  { code: "() => JSX", text: "Write a component that returns JSX." },
  { code: "atom()", text: "Declare atom() values you read in the view." },
  {
    code: "await renderToString()",
    text: "Render the component to HTML on the server.",
  },
  {
    code: "mount(..., { hydrate: true })",
    text: "Hydrate that HTML in the browser.",
  },
] as const;

export const FEATURE_DOC_LINKS = {
  syntax: { href: "/guide/ui/create", label: "Components guide" },
  signals: { href: "/guide/ui/state", label: "State guide" },
  rendering: { href: "/guide/ui/render", label: "Render & hydrate" },
} as const;

export const TIDE_DEMO_CODE = `import { atom } from "ilha";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@ilha/ui-sdk/segmented-control";

export const TideBoard = () => {
  const station = atom<"harbour" | "headland" | "cove">("harbour");
  const data = STATIONS[station()];

  return (
    <section class="tide-board">
      <SegmentedControl
        aria-label="Tide station"
        value={station()}
        onValueChange={(next) => {
          if (next) station.set(next as StationId);
        }}
      >
        <SegmentedControlItem value="harbour">Harbour</SegmentedControlItem>
        <SegmentedControlItem value="headland">Headland</SegmentedControlItem>
        <SegmentedControlItem value="cove">Cove</SegmentedControlItem>
      </SegmentedControl>

      <p>{data.name} · next high {data.nextHigh}</p>
    </section>
  );
};

// pages/index.astro — SSR the island, hydrate it in the browser
// <TideBoard client:load />`;
