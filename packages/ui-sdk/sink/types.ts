// Ported from vercel-labs/ui apps/docs/app/sink/tiles/bento/types.ts (Apache-2.0). React -> Ilha; behavior and styling unchanged.
import type { JSX } from "ilha/jsx-runtime";

/** How much of the grid a tile takes: one cell, two columns, two rows, or two by two. */
export type TileSize = "s" | "wide" | "tall" | "large";

/** The tile's ground. Demos read `--tile-*` variables, so they work on every tone. */
export type TileTone =
  | "white"
  | "paper"
  | "ink"
  | "blueprint"
  | "signal"
  | "sage"
  | "sky"
  | "butter";

export interface Tile {
  /** Unique, kebab-case, prefixed by its file, like "forms-plan-picker". */
  id: string;
  /** The bold run-in lead, one to four words ending with a period: "Pick a plan." */
  title: string;
  /** The gray continuation: one short sentence. */
  blurb?: string;
  size?: TileSize;
  tone?: TileTone;
  Demo: () => JSX.Element;
}

/** A tile with the ui-sdk names its code uses, read by scripts/tile-uses.mjs: components like "Slider", helpers like "createTypeahead". */
export type TaggedTile = Tile & { uses: string[] };
