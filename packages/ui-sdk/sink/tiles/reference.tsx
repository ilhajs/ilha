// Ported from vercel-labs/ui apps/docs/app/sink/tiles/reference.tsx (Apache-2.0). React -> Ilha; styled with StyleX.
import * as stylex from "@stylexjs/stylex";
import { atom } from "ilha";

import { Meter, MeterIndicator, MeterTrack } from "../../src/meter.tsx";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "../../src/slider.tsx";
import { Switch, SwitchThumb } from "../../src/switch.tsx";
import { Toggle, ToggleGroup } from "../../src/toggle.tsx";
import { Toolbar, ToolbarSeparator } from "../../src/toolbar.tsx";
import {
  BluetoothIcon,
  SpeakerHighIcon,
  SpeakerLowIcon,
  TextAlignCenterIcon,
  TextAlignLeftIcon,
  TextAlignRightIcon,
  TextBIcon,
  TextItalicIcon,
  TextUnderlineIcon,
  WifiHighIcon,
} from "../icons";
import { fonts, motion } from "../tokens.stylex.ts";
import type { Tile } from "../types";

const styles = stylex.create({
  radios: {
    width: "100%",
    maxWidth: 260,
    padding: 4,
    borderRadius: 16,
    backgroundColor: "var(--tile-surface-2)",
  },
  radio: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
  },
  radioDivider: {
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: "var(--tile-rule)",
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
  },
  radioIcon: {
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: "oklch(0.6 0.16 250)",
    color: "white",
  },
  radioIconAlt: {
    backgroundColor: "oklch(0.55 0.17 265)",
  },
  radioText: {
    display: "flex",
    flexDirection: "column",
    gap: 2,
    flex: 1,
    minWidth: 0,
    lineHeight: 1.3,
    fontWeight: 500,
  },
  radioDetail: {
    fontSize: 12,
    fontWeight: 400,
    color: "var(--tile-ink-3)",
  },
  switchRoot: {
    position: "relative",
    flex: "none",
    width: 42,
    height: 26,
    padding: 3,
    borderWidth: 0,
    borderRadius: 999,
    backgroundColor: "color-mix(in oklab, var(--tile-ink) 18%, transparent)",
    cursor: "pointer",
    transitionProperty: "background-color",
    transitionDuration: "160ms",
    transitionTimingFunction: motion.easeOut,
    outline: {
      default: null,
      ":focus-visible": "2px solid var(--tile-accent)",
    },
    outlineOffset: 2,
  },
  switchRootChecked: {
    backgroundColor: "oklch(0.68 0.17 150)",
  },
  switchThumb: {
    display: "block",
    width: 20,
    height: 20,
    borderRadius: "50%",
    backgroundColor: "white",
    boxShadow: "0 1px 3px oklch(0 0 0 / 0.25)",
    transform: "translateX(0)",
    transitionProperty: "transform",
    transitionDuration: "200ms",
    transitionTimingFunction: motion.easeOut,
  },
  switchThumbChecked: {
    transform: "translateX(16px)",
  },

  storage: {
    width: "100%",
    maxWidth: 240,
  },
  storageLead: {
    margin: 0,
    fontSize: 15,
    color: "var(--tile-ink-2)",
  },
  storageNumber: {
    margin: 0,
    fontFamily: fonts.serif,
    fontWeight: 400,
    fontSize: 64,
    lineHeight: 1,
    letterSpacing: "-0.02em",
    whiteSpace: "nowrap",
  },
  storageUnit: {
    fontSize: 28,
    color: "var(--tile-ink-2)",
  },
  meter: {
    marginTop: 16,
  },
  meterTrack: {
    height: 10,
    overflow: "hidden",
    borderRadius: 999,
    backgroundColor: "color-mix(in oklab, var(--tile-ink) 12%, transparent)",
  },
  meterFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: "var(--tile-accent)",
  },
  storageOf: {
    marginTop: 8,
    marginBottom: 0,
    fontSize: 13,
    color: "var(--tile-ink-3)",
  },

  volume: {
    width: "100%",
    maxWidth: 240,
    textAlign: "center",
  },
  slider: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    color: "var(--tile-ink-3)",
  },
  sliderControl: {
    flex: 1,
    paddingBlock: 10,
    cursor: "pointer",
  },
  sliderTrack: {
    position: "relative",
    height: 6,
    borderRadius: 999,
    backgroundColor: "var(--tile-surface-2)",
  },
  sliderFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: "var(--tile-ink)",
  },
  sliderThumb: {
    width: 20,
    height: 20,
    borderRadius: "50%",
    backgroundColor: "var(--tile-ink)",
    boxShadow: "0 0 0 4px var(--tile-bg)",
    transform: "scale(1)",
    transitionProperty: "transform",
    transitionDuration: "120ms",
    transitionTimingFunction: motion.easeOut,
    outline: {
      default: null,
      ":focus-visible": "2px solid var(--tile-accent)",
    },
    outlineOffset: 4,
  },
  sliderThumbDragging: {
    transform: "scale(1.15)",
  },
  volumeValue: {
    marginTop: 14,
    marginBottom: 0,
    fontFamily: fonts.serif,
    fontWeight: 400,
    fontSize: 44,
    lineHeight: 1,
    fontVariantNumeric: "tabular-nums",
  },

  format: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 18,
    width: "100%",
  },
  toolbar: {
    display: "flex",
    alignItems: "center",
    gap: 4,
    padding: 4,
    borderRadius: 12,
    backgroundColor: "var(--tile-surface)",
    boxShadow: "var(--tile-shadow)",
  },
  group: {
    display: "flex",
    gap: 2,
  },
  tool: {
    display: "grid",
    placeItems: "center",
    width: 32,
    height: 32,
    borderWidth: 0,
    borderRadius: 8,
    backgroundColor: {
      default: "transparent",
      ":hover": "color-mix(in oklab, var(--tile-ink) 6%, transparent)",
    },
    color: "var(--tile-ink-2)",
    cursor: "pointer",
    outline: {
      default: null,
      ":focus-visible": "2px solid var(--tile-accent)",
    },
    outlineOffset: 1,
  },
  toolPressed: {
    backgroundColor: "var(--tile-ink)",
    color: "var(--tile-surface)",
  },
  sep: {
    width: 1,
    height: 20,
    marginInline: 4,
    backgroundColor: "var(--tile-rule)",
  },
  sample: {
    width: "100%",
    maxWidth: 260,
    margin: 0,
    fontFamily: fonts.serif,
    fontWeight: 400,
    fontStyle: "normal",
    textDecoration: "none",
    fontSize: 26,
    lineHeight: 1.15,
  },
  sampleBold: { fontWeight: 600 },
  sampleItalic: { fontStyle: "italic" },
  sampleUnderline: { textDecoration: "underline" },
  alignLeft: { textAlign: "left" },
  alignCenter: { textAlign: "center" },
  alignRight: { textAlign: "right" },
});

function Radios() {
  const rows = [
    { label: "Wi-Fi", detail: "Studio 5G", icon: WifiHighIcon, on: true },
    {
      label: "Bluetooth",
      detail: "AirPods Pro",
      icon: BluetoothIcon,
      on: false,
    },
  ];
  return (
    <div {...stylex.props(styles.radios)}>
      {rows.map(({ label, detail, icon: Icon, on }, index) => (
        <label
          key={label}
          {...stylex.props(styles.radio, index > 0 && styles.radioDivider)}
        >
          <span
            {...stylex.props(
              styles.radioIcon,
              index > 0 && styles.radioIconAlt
            )}
          >
            <Icon weight="fill" size={16} />
          </span>
          <span {...stylex.props(styles.radioText)}>
            <span>{label}</span>
            <span {...stylex.props(styles.radioDetail)}>{detail}</span>
          </span>
          <Switch
            defaultChecked={on}
            className={(state) =>
              stylex.props(
                styles.switchRoot,
                state.checked && styles.switchRootChecked
              ).className
            }
          >
            <SwitchThumb
              className={(state) =>
                stylex.props(
                  styles.switchThumb,
                  state.checked && styles.switchThumbChecked
                ).className
              }
            />
          </Switch>
        </label>
      ))}
    </div>
  );
}

function Storage() {
  return (
    <div {...stylex.props(styles.storage)}>
      <p {...stylex.props(styles.storageLead)}>Using</p>
      <p {...stylex.props(styles.storageNumber)}>
        14.2<span {...stylex.props(styles.storageUnit)}> GB</span>
      </p>
      <Meter
        value={71}
        aria-label="Storage used"
        {...stylex.props(styles.meter)}
      >
        <MeterTrack {...stylex.props(styles.meterTrack)}>
          <MeterIndicator {...stylex.props(styles.meterFill)} />
        </MeterTrack>
      </Meter>
      <p {...stylex.props(styles.storageOf)}>of 20 GB on your plan</p>
    </div>
  );
}

function Volume() {
  const volume = atom(64);
  return (
    <div {...stylex.props(styles.volume)}>
      <Slider
        value={volume()}
        onValueChange={(value) => volume.set(value as number)}
        {...stylex.props(styles.slider)}
      >
        <SpeakerLowIcon weight="fill" size={16} aria-hidden />
        <SliderControl {...stylex.props(styles.sliderControl)}>
          <SliderTrack {...stylex.props(styles.sliderTrack)}>
            <SliderIndicator {...stylex.props(styles.sliderFill)} />
            <SliderThumb
              aria-label="Volume"
              className={(state) =>
                stylex.props(
                  styles.sliderThumb,
                  state.dragging && styles.sliderThumbDragging
                ).className
              }
            />
          </SliderTrack>
        </SliderControl>
        <SpeakerHighIcon weight="fill" size={16} aria-hidden />
      </Slider>
      <p {...stylex.props(styles.volumeValue)}>{volume()}%</p>
    </div>
  );
}

function Formatting() {
  const marks = atom<string[]>(["bold"]);
  const align = atom<string[]>(["left"]);
  const isBold = marks().includes("bold");
  const isItalic = marks().includes("italic");
  const isUnderline = marks().includes("underline");
  const alignment = align()[0] ?? "left";
  return (
    <div {...stylex.props(styles.format)}>
      <Toolbar aria-label="Formatting" {...stylex.props(styles.toolbar)}>
        <ToggleGroup
          multiple
          aria-label="Text style"
          value={marks()}
          onValueChange={(value) => marks.set(value)}
          {...stylex.props(styles.group)}
        >
          <Toggle
            value="bold"
            aria-label="Bold"
            className={(state) =>
              stylex.props(styles.tool, state.pressed && styles.toolPressed)
                .className
            }
          >
            <TextBIcon weight="bold" size={16} />
          </Toggle>
          <Toggle
            value="italic"
            aria-label="Italic"
            className={(state) =>
              stylex.props(styles.tool, state.pressed && styles.toolPressed)
                .className
            }
          >
            <TextItalicIcon weight="bold" size={16} />
          </Toggle>
          <Toggle
            value="underline"
            aria-label="Underline"
            className={(state) =>
              stylex.props(styles.tool, state.pressed && styles.toolPressed)
                .className
            }
          >
            <TextUnderlineIcon weight="bold" size={16} />
          </Toggle>
        </ToggleGroup>
        <ToolbarSeparator {...stylex.props(styles.sep)} />
        <ToggleGroup
          aria-label="Alignment"
          value={align()}
          deselectable={false}
          onValueChange={(value) => align.set(value)}
          {...stylex.props(styles.group)}
        >
          <Toggle
            value="left"
            aria-label="Align left"
            className={(state) =>
              stylex.props(styles.tool, state.pressed && styles.toolPressed)
                .className
            }
          >
            <TextAlignLeftIcon weight="bold" size={16} />
          </Toggle>
          <Toggle
            value="center"
            aria-label="Align center"
            className={(state) =>
              stylex.props(styles.tool, state.pressed && styles.toolPressed)
                .className
            }
          >
            <TextAlignCenterIcon weight="bold" size={16} />
          </Toggle>
          <Toggle
            value="right"
            aria-label="Align right"
            className={(state) =>
              stylex.props(styles.tool, state.pressed && styles.toolPressed)
                .className
            }
          >
            <TextAlignRightIcon weight="bold" size={16} />
          </Toggle>
        </ToggleGroup>
      </Toolbar>
      <p
        {...stylex.props(
          styles.sample,
          isBold && styles.sampleBold,
          isItalic && styles.sampleItalic,
          isUnderline && styles.sampleUnderline,
          alignment === "left" && styles.alignLeft,
          alignment === "center" && styles.alignCenter,
          alignment === "right" && styles.alignRight
        )}
      >
        The quick brown fox
      </p>
    </div>
  );
}

export const tiles: Tile[] = [
  {
    id: "reference-switches",
    title: "Stay connected.",
    blurb: "Switches that slide and submit.",
    Demo: Radios,
  },
  {
    id: "reference-storage",
    title: "Know your quota.",
    blurb: "A meter, not a progress bar.",
    tone: "butter",
    Demo: Storage,
  },
  {
    id: "reference-volume",
    title: "Turn it up.",
    blurb: "Drag, click or use the arrows.",
    tone: "ink",
    Demo: Volume,
  },
  {
    id: "reference-format",
    title: "One tab stop.",
    blurb: "Two toggle groups inside a toolbar.",
    tone: "paper",
    Demo: Formatting,
  },
];
