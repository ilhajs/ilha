import { defineConfig } from "tsdown";

export default defineConfig({
  dts: false,
  entry: ["src/index.ts", "src/server.ts", "src/vite.ts"],
  external: [
    "ilha",
    "effect",
    "vite",
    "@inertiajs/core",
    /^@inertiajs\//u,
    /^node:/u,
  ],
  minify: false,
  platform: "neutral",
});
