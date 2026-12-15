import {
  SegmentedControl,
  SegmentedControlItem,
} from "@ilha/ui-sdk/segmented-control";
import { Switch, SwitchThumb } from "@ilha/ui-sdk/switch";
import { atom } from "ilha";

/**
 * A small working island for the homepage.
 *
 * It is server-rendered and hydrated as an Astro island
 * (`<TideBoard client:load />`). The station switcher and unit toggle are
 * headless `@ilha/ui-sdk` primitives; the readout is plain Ilha state.
 */
const STATIONS = {
  harbour: {
    code: "01",
    name: "Harbour",
    place: "Cais do Porto",
    coordinates: "38°42′N · 9°08′W",
    condition: "Calm approach",
    swell: 1.2,
    period: 8,
    wind: "14 kn NW",
    water: 17,
    nextHigh: "14:32",
    curve: [
      0.22, 0.34, 0.52, 0.7, 0.86, 0.95, 0.84, 0.62, 0.42, 0.3, 0.24, 0.32,
      0.48,
    ],
  },
  headland: {
    code: "02",
    name: "Headland",
    place: "Ponta do Cabo",
    coordinates: "38°43′N · 9°10′W",
    condition: "Clean and lining up",
    swell: 2.4,
    period: 12,
    wind: "21 kn N",
    water: 16,
    nextHigh: "14:41",
    curve: [
      0.18, 0.3, 0.54, 0.78, 0.94, 0.88, 0.68, 0.44, 0.28, 0.2, 0.26, 0.44,
      0.66,
    ],
  },
  cove: {
    code: "03",
    name: "Cove",
    place: "Enseada",
    coordinates: "38°41′N · 9°06′W",
    condition: "Gentle inside the point",
    swell: 0.8,
    period: 7,
    wind: "9 kn SW",
    water: 18,
    nextHigh: "14:26",
    curve: [
      0.3, 0.42, 0.58, 0.72, 0.82, 0.9, 0.86, 0.7, 0.48, 0.34, 0.28, 0.36, 0.52,
    ],
  },
} as const;

type StationId = keyof typeof STATIONS;

const STATION_IDS: readonly StationId[] = ["harbour", "headland", "cove"];

const isStationId = (value: string | null): value is StationId =>
  value === "harbour" || value === "headland" || value === "cove";

const curvePath = (
  values: readonly [number, number, ...number[]],
  width: number,
  height: number
) => {
  const step = width / (values.length - 1);

  const point = (value: number, index: number) => ({
    x: Number((index * step).toFixed(2)),
    y: Number((height - value * height).toFixed(2)),
  });

  let current = point(values[0], 0);
  let peak = current;
  let line = `M ${current.x} ${current.y}`;

  for (const [index, value] of values.entries()) {
    if (index === 0) {
      continue;
    }

    const next = point(value, index);
    const mid = Number(((current.x + next.x) / 2).toFixed(2));
    line += ` C ${mid} ${current.y} ${mid} ${next.y} ${next.x} ${next.y}`;

    if (next.y < peak.y) {
      peak = next;
    }

    current = next;
  }

  return {
    line,
    area: `${line} L ${width} ${height} L 0 ${height} Z`,
    peak,
  };
};

export const TideBoard = () => {
  const stationId = atom<StationId>("harbour");
  const imperial = atom(false);

  const station = STATIONS[stationId()];

  const swell = imperial()
    ? `${(station.swell * 3.28084).toFixed(1)} ft`
    : `${station.swell.toFixed(1)} m`;

  const water = imperial()
    ? `${Math.round((station.water * 9) / 5 + 32)} °F`
    : `${station.water} °C`;

  const graph = curvePath(station.curve, 320, 68);

  return (
    <div class="tide-board">
      <header class="tide-head">
        <div class="tide-head-copy">
          <p class="tide-kicker">
            <span class="tide-signal" aria-hidden="true"></span>
            Sample data · server-rendered, hydrated here
          </p>
          <h3 class="tide-title">
            {station.name}
            <span class="tide-place"> / {station.place}</span>
          </h3>
        </div>
        <p class="tide-sheet">
          STATION {station.code} / 03
          <span>{station.coordinates}</span>
        </p>
      </header>

      <div class="tide-controls">
        <SegmentedControl
          aria-label="Tide station"
          class="tide-seg"
          value={stationId()}
          onValueChange={(next) => {
            if (isStationId(next)) {
              stationId.set(next);
            }
          }}
        >
          {STATION_IDS.map((id) => (
            <SegmentedControlItem
              key={id}
              value={id}
              class={(state) =>
                state.checked ? "tide-seg-item is-checked" : "tide-seg-item"
              }
            >
              {STATIONS[id].name}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>

        <div class="tide-unit" role="group" aria-label="Units">
          <button
            type="button"
            aria-pressed={!imperial()}
            onClick={() => imperial.set(false)}
            style={{
              padding: "0.5rem 0.35rem",
              margin: "-0.5rem -0.35rem",
              border: 0,
              background: "transparent",
              color: imperial() ? "var(--tide-muted)" : "var(--tide-ink)",
              font: "inherit",
              letterSpacing: "inherit",
              textTransform: "inherit",
              cursor: "pointer",
            }}
          >
            Metric
          </button>
          <Switch
            aria-label="Show imperial units"
            class="tide-switch"
            checked={imperial()}
            onCheckedChange={(checked) => imperial.set(checked)}
          >
            <SwitchThumb class="tide-switch-thumb" />
          </Switch>
          <button
            type="button"
            aria-pressed={imperial()}
            onClick={() => imperial.set(true)}
            style={{
              padding: "0.5rem 0.35rem",
              margin: "-0.5rem -0.35rem",
              border: 0,
              background: "transparent",
              color: imperial() ? "var(--tide-ink)" : "var(--tide-muted)",
              font: "inherit",
              letterSpacing: "inherit",
              textTransform: "inherit",
              cursor: "pointer",
            }}
          >
            Imperial
          </button>
        </div>
      </div>

      <div class="tide-body">
        <dl class="tide-metrics">
          <div class="tide-metric">
            <dt>Swell</dt>
            <dd>{swell}</dd>
            <small>{station.period} s period</small>
          </div>
          <div class="tide-metric">
            <dt>Wind</dt>
            <dd>{station.wind}</dd>
            <small>offshore</small>
          </div>
          <div class="tide-metric">
            <dt>Water</dt>
            <dd>{water}</dd>
            <small>sample reading</small>
          </div>
          <div class="tide-metric">
            <dt>Next high</dt>
            <dd>{station.nextHigh}</dd>
            <small>sample forecast · local tide</small>
          </div>
        </dl>

        <figure class="tide-curve">
          <div style={{ position: "relative", width: "100%" }}>
            <svg
              viewBox="0 0 320 84"
              role="img"
              aria-label={`Sample tide curve for ${station.name}`}
              preserveAspectRatio="none"
            >
              <g class="tide-curve-grid">
                <path d="M0 17 H320 M0 34 H320 M0 51 H320 M0 68 H320"></path>
                <path d="M80 0 V68 M160 0 V68 M240 0 V68"></path>
              </g>
              <path class="tide-curve-area" d={graph.area}></path>
              <path class="tide-curve-line" d={graph.line}></path>
            </svg>
            <span
              class="tide-curve-pin"
              aria-hidden="true"
              style={{
                position: "absolute",
                left: `${(graph.peak.x / 320) * 100}%`,
                top: `${(graph.peak.y / 84) * 100}%`,
                width: "0.55rem",
                height: "0.55rem",
                transform: "translate(-50%, -50%)",
                boxSizing: "border-box",
                border: "2px solid var(--tide-ocean)",
                borderRadius: "999px",
                background: "var(--tide-paper)",
                pointerEvents: "none",
              }}
            ></span>
          </div>
          <figcaption>
            <span>Sample cycle · relative height</span>
            <span>Not a forecast</span>
          </figcaption>
        </figure>
      </div>

      <footer class="tide-foot">
        <span class="tide-status">
          <span class="tide-signal" aria-hidden="true"></span>
          {station.condition}
        </span>
      </footer>
    </div>
  );
};
