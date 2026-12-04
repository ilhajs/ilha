// Ported from vercel-labs/ui apps/docs/app/sink/tiles/bento/filter.tsx (Apache-2.0). React -> Ilha; styled with StyleX.
import * as stylex from "@stylexjs/stylex";
import { atom } from "ilha";

import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "../src/segmented-control.tsx";
import { XIcon } from "./icons";
import { colors, fonts, motion } from "./tokens.stylex.ts";

const styles = stylex.create({
  bar: {
    position: "fixed",
    bottom: 20,
    left: "50%",
    zIndex: 20,
    display: "flex",
    alignItems: "center",
    gap: 10,
    maxWidth: "calc(100vw - 32px)",
    paddingTop: 6,
    paddingRight: 6,
    paddingBottom: 6,
    paddingLeft: 14,
    backgroundColor: colors.ink,
    color: colors.paper,
    boxShadow:
      "0 0 0 1px color-mix(in oklab, oklch(0.968 0.008 85) 14%, transparent), 0 12px 32px -12px oklch(0.2 0.02 60 / 0.5)",
    transform: "translate(-50%, calc(100% + 28px))",
    opacity: 0,
    transitionProperty: "transform, opacity",
    transitionDuration: "320ms, 200ms",
    transitionTimingFunction: motion.easeOut,
  },
  barOpen: {
    transform: "translate(-50%, 0)",
    opacity: 1,
  },
  count: {
    flex: "none",
    margin: 0,
    fontFamily: fonts.mono,
    fontSize: 12,
    fontWeight: 500,
    lineHeight: 1,
    color: "color-mix(in oklab, oklch(0.968 0.008 85) 70%, transparent)",
    whiteSpace: "nowrap",
  },
  names: {
    display: "flex",
    gap: 4,
    minWidth: 0,
    margin: 0,
    padding: 0,
    overflowX: "auto",
    scrollbarWidth: "none",
    listStyle: "none",
  },
  name: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    height: 28,
    paddingInline: 8,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: {
      default: "color-mix(in oklab, oklch(0.968 0.008 85) 22%, transparent)",
      ":hover": "color-mix(in oklab, oklch(0.968 0.008 85) 55%, transparent)",
    },
    backgroundColor: "transparent",
    color: colors.paper,
    fontFamily: fonts.mono,
    fontSize: 12,
    lineHeight: 1,
    whiteSpace: "nowrap",
    cursor: "pointer",
    outline: {
      default: null,
      ":focus-visible": `2px solid ${colors.signal}`,
    },
    outlineOffset: 2,
  },
  mode: {
    position: "relative",
    isolation: "isolate",
    flex: "none",
    display: "inline-flex",
    padding: 2,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "color-mix(in oklab, oklch(0.968 0.008 85) 22%, transparent)",
  },
  modeIndicator: {
    position: "absolute",
    zIndex: -1,
    top: "var(--segmented-control-indicator-top)",
    left: "var(--segmented-control-indicator-left)",
    width: "var(--segmented-control-indicator-width)",
    height: "var(--segmented-control-indicator-height)",
    backgroundColor: colors.paper,
    transitionProperty: "left, width",
    transitionDuration: "200ms",
    transitionTimingFunction: motion.easeOut,
  },
  modeBtn: {
    height: 22,
    paddingInline: 8,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: colors.paper,
    fontFamily: fonts.sans,
    fontSize: 12,
    fontWeight: 500,
    lineHeight: 1,
    cursor: "pointer",
    outline: {
      default: null,
      ":focus-visible": `2px solid ${colors.signal}`,
    },
    outlineOffset: 2,
  },
  modeBtnChecked: {
    color: colors.ink,
  },
  clear: {
    flex: "none",
    height: 28,
    paddingInline: 12,
    borderWidth: 0,
    backgroundColor: {
      default: colors.paper,
      ":hover": colors.raised,
    },
    color: colors.ink,
    fontFamily: fonts.sans,
    fontSize: 13,
    fontWeight: 500,
    lineHeight: 1,
    whiteSpace: "nowrap",
    cursor: "pointer",
    outline: {
      default: null,
      ":focus-visible": `2px solid ${colors.signal}`,
    },
    outlineOffset: 2,
  },
});

interface Props {
  selected: string[];
  onSelectedChange: (names: string[]) => void;
  mode: "any" | "all";
  onModeChange: (mode: "any" | "all") => void;
  shown: number;
}

export function Filter(props: Props) {
  const { selected, mode, shown, onSelectedChange, onModeChange } = props;
  const names = atom(selected);

  // Clearing keeps the last names on the bar while it slides away.
  if (selected.length && selected !== names()) {
    const next = selected;
    queueMicrotask(() => {
      names.set(next);
    });
  }

  const open = selected.length > 0;

  return (
    <section
      {...stylex.props(styles.bar, open && styles.barOpen)}
      aria-label="Filters"
      data-open={open ? "" : undefined}
      inert={!open}
    >
      <p {...stylex.props(styles.count)} aria-live="polite">
        {open ? `${shown} ${shown === 1 ? "tile" : "tiles"}` : ""}
      </p>
      <ul {...stylex.props(styles.names)}>
        {names().map((name) => (
          <li key={name}>
            <button
              type="button"
              {...stylex.props(styles.name)}
              aria-label={`Remove ${name}`}
              onclick={() =>
                onSelectedChange(selected.filter((other) => other !== name))
              }
            >
              {name}
              <XIcon size={11} weight="bold" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {selected.length > 1 && (
        <SegmentedControl
          class="filter-mode"
          {...stylex.props(styles.mode)}
          aria-label="Match"
          value={mode}
          onValueChange={(value) => value && onModeChange(value)}
        >
          <SegmentedControlIndicator
            class="filter-mode-indicator"
            {...stylex.props(styles.modeIndicator)}
          />
          <SegmentedControlItem
            value="any"
            className={(state) =>
              stylex.props(
                styles.modeBtn,
                state.checked && styles.modeBtnChecked
              ).className
            }
          >
            Any
          </SegmentedControlItem>
          <SegmentedControlItem
            value="all"
            className={(state) =>
              stylex.props(
                styles.modeBtn,
                state.checked && styles.modeBtnChecked
              ).className
            }
          >
            All
          </SegmentedControlItem>
        </SegmentedControl>
      )}
      <button
        type="button"
        {...stylex.props(styles.clear)}
        onclick={() => onSelectedChange([])}
      >
        Clear filters
      </button>
    </section>
  );
}
