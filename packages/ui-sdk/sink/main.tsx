// Sink entry: the vercel-labs/ui docs sink ported to @ilha/ui-sdk, styled with StyleX.
import * as stylex from "@stylexjs/stylex";
import { mount } from "ilha";

import { OverlayHost } from "../src/overlays.tsx";
import { SinkPage } from "./sink-page.tsx";
import { colors, fonts, motion } from "./tokens.stylex.ts";

// Keep tokens.stylex.ts in the bundle graph so Bun loads it through the StyleX
// plugin (package.json sets sideEffects: false for the library build).
void [colors, fonts, motion];

const styles = stylex.create({
  header: {
    position: "sticky",
    top: 0,
    zIndex: 10,
    backgroundColor: colors.canvas,
  },
  headerInner: {
    boxSizing: "border-box",
    display: "flex",
    alignItems: "center",
    height: 64,
    maxWidth: 1480,
    marginInline: "auto",
    paddingInline: {
      default: 28,
      "@media (max-width: 640px)": 16,
    },
    position: "relative",
    "::after": {
      content: '""',
      position: "absolute",
      left: {
        default: 28,
        "@media (max-width: 640px)": 16,
      },
      right: {
        default: 28,
        "@media (max-width: 640px)": 16,
      },
      bottom: 0,
      height: 1,
      backgroundColor: colors.rule,
    },
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    flexShrink: 0,
  },
  brandLink: {
    color: colors.ink,
    textDecoration: "none",
    fontFamily: fonts.sans,
    fontSize: 16,
    fontWeight: 600,
    letterSpacing: "-0.02em",
  },
  brandSep: {
    color: "color-mix(in oklab, oklch(0.22 0.015 60) 22%, transparent)",
    fontSize: 18,
    fontWeight: 300,
  },
  brandPill: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    color: colors.ink,
    textDecoration: "none",
    fontFamily: fonts.sans,
    fontSize: 14,
    fontWeight: 700,
    letterSpacing: "-0.01em",
  },
  brandBadge: {
    display: "inline-flex",
    alignItems: "center",
    paddingBlock: 1,
    paddingInline: 7,
    borderWidth: 1.5,
    borderStyle: "solid",
    borderColor: "currentColor",
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: "0.03em",
  },
  nav: {
    display: {
      default: "flex",
      "@media (max-width: 640px)": "none",
    },
    alignItems: "center",
    gap: 24,
    marginLeft: 36,
  },
  navLink: {
    color: {
      default: colors.ink2,
      ":hover": colors.ink,
    },
    textDecoration: "none",
    fontFamily: fonts.sans,
    fontSize: 14,
    transitionProperty: "color",
    transitionDuration: "120ms",
  },
  navLinkCurrent: {
    color: colors.ink,
  },
  actions: {
    marginLeft: "auto",
    display: "flex",
    alignItems: "center",
    gap: 12,
  },
  cta: {
    display: "inline-flex",
    alignItems: "center",
    height: 32,
    paddingInline: 12,
    backgroundColor: colors.ink,
    color: colors.canvas,
    textDecoration: "none",
    fontFamily: fonts.sans,
    fontSize: 13.5,
    fontWeight: 500,
    opacity: {
      default: 1,
      ":hover": 0.85,
    },
    transitionProperty: "opacity",
    transitionDuration: "120ms",
  },
  footerInner: {
    boxSizing: "border-box",
    maxWidth: 1480,
    marginInline: "auto",
    paddingTop: 0,
    paddingInline: {
      default: 28,
      "@media (max-width: 640px)": 16,
    },
    paddingBottom: {
      default: 40,
      "@media (max-width: 640px)": 32,
    },
    color: colors.ink2,
    fontFamily: fonts.sans,
    fontSize: 13,
  },
  footerCopy: {
    margin: 0,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: colors.rule,
  },
  footerLink: {
    color: colors.ink,
    textDecoration: "underline",
    textUnderlineOffset: 2,
  },
});

function App() {
  return (
    <>
      <header {...stylex.props(styles.header)}>
        <div {...stylex.props(styles.headerInner)}>
          <div {...stylex.props(styles.brand)}>
            <a
              {...stylex.props(styles.brandLink)}
              href="https://ilha.build"
              target="_blank"
              rel="noreferrer"
            >
              ilha
            </a>
            <span {...stylex.props(styles.brandSep)} aria-hidden="true">
              /
            </span>
            <a {...stylex.props(styles.brandPill)} href="./">
              UI <span {...stylex.props(styles.brandBadge)}>SDK</span>
            </a>
          </div>
          <nav {...stylex.props(styles.nav)} aria-label="Links">
            <a
              {...stylex.props(styles.navLink, styles.navLinkCurrent)}
              href="./"
              aria-current="page"
            >
              Sink
            </a>
            <a
              {...stylex.props(styles.navLink)}
              href="https://ui-sdk.dev/sink"
              target="_blank"
              rel="noreferrer"
            >
              Upstream
            </a>
            <a
              {...stylex.props(styles.navLink)}
              href="https://ilha.build"
              target="_blank"
              rel="noreferrer"
            >
              Ilha
            </a>
          </nav>
          <div {...stylex.props(styles.actions)}>
            <a
              {...stylex.props(styles.cta)}
              href="https://github.com/ilhajs/ilha/tree/main/packages/ui-sdk"
              target="_blank"
              rel="noreferrer"
            >
              GitHub
            </a>
          </div>
        </div>
      </header>
      <SinkPage />
      <OverlayHost />
      <footer>
        <div {...stylex.props(styles.footerInner)}>
          <p {...stylex.props(styles.footerCopy)}>
            Ported from{" "}
            <a
              {...stylex.props(styles.footerLink)}
              href="https://ui-sdk.dev/sink"
              target="_blank"
              rel="noreferrer"
            >
              ui-sdk.dev/sink
            </a>{" "}
            (
            <a
              {...stylex.props(styles.footerLink)}
              href="https://github.com/vercel-labs/ui"
              target="_blank"
              rel="noreferrer"
            >
              vercel-labs/ui
            </a>
            , Apache-2.0) to{" "}
            <a
              {...stylex.props(styles.footerLink)}
              href="https://github.com/ilhajs/ilha/tree/main/packages/ui-sdk"
              target="_blank"
              rel="noreferrer"
            >
              @ilha/ui-sdk
            </a>
            . Styled with{" "}
            <a
              {...stylex.props(styles.footerLink)}
              href="https://stylexjs.com"
              target="_blank"
              rel="noreferrer"
            >
              StyleX
            </a>
            .
          </p>
        </div>
      </footer>
    </>
  );
}

mount(document.querySelector("#app")!, App);
