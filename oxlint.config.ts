import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import astro from "ultracite/oxlint/astro";
import core from "ultracite/oxlint/core";

export default defineConfig({
  extends: [antiSlop, astro, core],
  ignorePatterns: [
    ...(core.ignorePatterns ?? []),
    // Third-party Apache-2.0 port of vercel-labs/ui sink demo (not published).
    "packages/ui-sdk/sink/**",
  ],
  overrides: [
    {
      // Ported 1:1 from @ui-sdk/solid over @ui-sdk/core: preserve upstream
      // function declarations, @stable JSDoc tags, root barrel, and dynamic
      // primitive adapter boundaries while keeping correctness rules active.
      files: ["packages/ui-sdk/src/**"],
      rules: {
        "anti-slop/no-chained-type-assertions": "off",
        "anti-slop/no-known-value-widening": "off",
        "anti-slop/no-runtime-typeof": "off",
        "anti-slop/no-shape-in-symbol-names": "off",
        "anti-slop/no-unknown-parameters": "off",
        "anti-slop/no-unknown-returns": "off",
        "anti-slop/no-unsafe-dictionary-type": "off",
        "anti-slop/require-readable-spacing": "off",
        "anti-slop/require-safety-comment-for-type-assertion": "off",
        "func-style": "off",
        "jsdoc/check-tag-names": "off",
        "no-use-before-define": "off",
        "oxc/no-barrel-file": "off",
        "typescript/no-explicit-any": "off",
      },
    },
  ],
});
