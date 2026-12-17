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
