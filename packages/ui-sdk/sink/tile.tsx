// Ported from vercel-labs/ui apps/docs/app/sink/tiles/bento/tile.tsx (Apache-2.0). React -> Ilha; styled with StyleX.
import * as stylex from "@stylexjs/stylex";
import { ErrorBoundary } from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import { Toggle } from "../src/toggle.tsx";
import { colors, fonts } from "./tokens.stylex.ts";
import type { TaggedTile as TileData } from "./types";

const styles = stylex.create({
  copy: {
    paddingTop: 0,
    paddingInline: 20,
    paddingBottom: 18,
  },
  title: {
    margin: 0,
    fontSize: 15,
    lineHeight: 1.35,
    color: "var(--tile-ink-2)",
    textWrap: "pretty",
  },
  titleStrong: {
    fontWeight: 600,
    color: "var(--tile-ink)",
  },
  uses: {
    display: "flex",
    gap: 4,
    marginTop: 7,
    marginInline: -4,
    marginBottom: 0,
    paddingBlock: 3,
    paddingInline: 4,
    overflowX: "auto",
    scrollbarWidth: "none",
    maskImage:
      "linear-gradient(to right, black calc(100% - 28px), transparent)",
  },
  use: {
    flex: "none",
    display: "inline-flex",
    alignItems: "center",
    height: 22,
    paddingInline: 8,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: {
      default: "color-mix(in oklab, var(--tile-ink) 16%, transparent)",
      ":hover": "color-mix(in oklab, var(--tile-ink) 40%, transparent)",
    },
    backgroundColor: "transparent",
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: 500,
    lineHeight: 1,
    color: {
      default: "var(--tile-ink-2)",
      ":hover": "var(--tile-ink)",
    },
    cursor: "pointer",
    transitionProperty: "background-color, border-color, color",
    transitionDuration: "120ms",
    outline: {
      default: null,
      ":focus-visible": `2px solid ${colors.signal}`,
    },
    outlineOffset: 2,
  },
  usePressed: {
    backgroundColor: "var(--tile-ink)",
    borderColor: "var(--tile-ink)",
    color: "var(--tile-bg)",
  },
  error: {
    margin: 0,
    fontFamily: fonts.mono,
    fontSize: 12,
    color: "oklch(0.55 0.2 25)",
  },
});

function Boundary(props: { id: string; children: JSX.Element }) {
  return (
    <ErrorBoundary
      fallback={({ error }) => (
        <p {...stylex.props(styles.error)} role="alert">
          {props.id} failed: {(error as Error).message}
        </p>
      )}
    >
      {props.children}
    </ErrorBoundary>
  );
}

// Picking a tag rerenders every tile's tags, never its demo.
function Stage(props: { id: string; Demo: () => JSX.Element }) {
  const { Demo } = props;

  return (
    <div class="tile-stage">
      <Boundary id={props.id}>
        <Demo />
      </Boundary>
    </div>
  );
}

interface Props {
  tile: TileData;
  hidden: boolean;
  selected: ReadonlySet<string>;
  onToggle: (name: string, pressed: boolean) => void;
}

export function Tile(props: Props) {
  const { tile } = props;

  return (
    <article
      class="tile"
      data-size={tile.size ?? "s"}
      data-tone={tile.tone ?? "white"}
      id={tile.id}
      hidden={props.hidden}
    >
      <Stage id={tile.id} Demo={tile.Demo} />
      <footer {...stylex.props(styles.copy)}>
        <p {...stylex.props(styles.title)}>
          <strong {...stylex.props(styles.titleStrong)}>{tile.title}</strong>{" "}
          {tile.blurb}
        </p>
        <div
          class={["tile-uses", stylex.attrs(styles.uses).class]
            .filter(Boolean)
            .join(" ")}
          aria-label="Uses"
        >
          {tile.uses.map((name) => {
            const pressed = props.selected.has(name);

            return (
              <Toggle
                key={name}
                class="tile-use"
                {...stylex.props(styles.use, pressed && styles.usePressed)}
                pressed={pressed}
                onPressedChange={(next) => props.onToggle(name, next)}
              >
                {name}
              </Toggle>
            );
          })}
        </div>
      </footer>
    </article>
  );
}
