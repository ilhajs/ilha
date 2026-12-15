import ultracite from "ultracite/oxfmt";
import antiSlop from "ultracite/oxlint/anti-slop";
import astro from "ultracite/oxlint/astro";
import core from "ultracite/oxlint/core";
import { defineConfig } from "vite-plus";

const IGNORE_PATTERNS = ["dist", ".blume", ".blume-verify", ".astro"];

export default defineConfig({
  fmt: {
    ...ultracite,
    ignorePatterns: [...(ultracite.ignorePatterns ?? []), ...IGNORE_PATTERNS],
  },
  lint: {
    ...core,
    jsPlugins: antiSlop.jsPlugins,
    ignorePatterns: [...(core.ignorePatterns ?? []), ...IGNORE_PATTERNS],
    rules: {
      ...antiSlop.rules,
      ...astro.rules,
      ...core.rules,
    },
  },
  staged: {
    "*": "vp check --fix",
  },
});
