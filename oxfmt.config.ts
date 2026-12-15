import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  // Documentation site is a standalone Vite+ app checked by its own `vp check`.
  ignorePatterns: [...(ultracite.ignorePatterns ?? []), "apps/website/**"],
});
