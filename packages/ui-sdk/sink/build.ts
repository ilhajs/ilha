import { copyFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createStylexBunPlugin } from "@stylexjs/unplugin/bun";

const sinkDir = import.meta.dirname;
const require = createRequire(import.meta.url);
const geistFontsDir = join(
  dirname(require.resolve("geist/package.json")),
  "dist",
  "fonts"
);

/** Geist woff2 files served next to the page (SIL OFL, geist npm package). */
const fonts: [string, string][] = [
  ["geist-sans/Geist-Variable.woff2", "Geist-Variable.woff2"],
  ["geist-mono/GeistMono-Variable.woff2", "GeistMono-Variable.woff2"],
  ["geist-serif/GeistSerif-Regular.woff2", "GeistSerif-Regular.woff2"],
  ["geist-pixel/GeistPixel-Square.woff2", "GeistPixel-Square.woff2"],
];

const documentCss = `
      @font-face {
        font-family: "Geist";
        src: url("./fonts/Geist-Variable.woff2") format("woff2");
        font-style: normal;
        font-weight: 100 900;
        font-display: swap;
      }
      @font-face {
        font-family: "Geist Mono";
        src: url("./fonts/GeistMono-Variable.woff2") format("woff2");
        font-style: normal;
        font-weight: 100 900;
        font-display: swap;
      }
      @font-face {
        font-family: "Geist Serif Regular";
        src: url("./fonts/GeistSerif-Regular.woff2") format("woff2");
        font-style: normal;
        font-weight: 400;
        font-display: swap;
      }
      @font-face {
        font-family: "Geist Pixel Square";
        src: url("./fonts/GeistPixel-Square.woff2") format("woff2");
        font-style: normal;
        font-weight: 500;
        font-display: swap;
      }
      :root {
        --font-geist: "Geist";
        --font-geist-mono: "Geist Mono";
        --font-geist-serif-regular: "Geist Serif Regular";
        --font-geist-pixel-square: "Geist Pixel Square";
        --canvas: oklch(0.968 0.008 85);
      }
      html,
      body {
        margin: 0;
        padding: 0;
        background: var(--canvas);
        color: oklch(0.22 0.015 60);
        font-family: var(--font-geist), ui-sans-serif, system-ui, sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      .sink {
        box-sizing: border-box;
      }
`;

/** Bundle the sink app with StyleX and write a static site into `outDir` (default `sink/`). */
export const buildSink = async (outDir: string = sinkDir): Promise<void> => {
  await mkdir(outDir, { recursive: true });
  const stylexCssPath = join(outDir, "stylex.css");

  const result = await Bun.build({
    entrypoints: [join(sinkDir, "main.tsx")],
    external: [],
    minify: true,
    sourcemap: "none",
    target: "browser",
    plugins: [
      createStylexBunPlugin({
        dev: false,
        runtimeInjection: false,
        useCSSLayers: false,
        bunDevCssOutput: stylexCssPath,
      }),
    ],
  });

  if (!result.success) {
    for (const log of result.logs) {
      console.error(log);
    }

    throw new Error("example bundle failed");
  }

  const bundle = await result.outputs[0].text();

  const tileCssFiles = (await readdir(join(sinkDir, "tiles")))
    .filter((file) => file.endsWith(".css"))
    .sort();

  const links = [
    `    <link rel="stylesheet" href="./bento.css" />`,
    ...tileCssFiles.map(
      (file) => `    <link rel="stylesheet" href="./tiles/${file}" />`
    ),
    `    <link rel="stylesheet" href="./stylex.css" />`,
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Sink · @ilha/ui-sdk</title>
    <meta
      name="description"
      content="A hundred small interfaces built on @ilha/ui-sdk, tagged with the components and behaviors each one uses."
    />
    <style>${documentCss}    </style>
${links}
  </head>
  <body>
    <div id="app"></div>
    <script type="module">${bundle}</script>
  </body>
</html>
`;

  await writeFile(join(outDir, "index.html"), html);

  const fontsDir = join(outDir, "fonts");
  await mkdir(fontsDir, { recursive: true });

  for (const [from, to] of fonts) {
    await copyFile(join(geistFontsDir, from), join(fontsDir, to));
  }

  // When building into a separate output directory (e.g. GitHub Pages), copy
  // the sink stylesheets alongside index.html and disable Jekyll processing.
  if (resolve(outDir) !== resolve(sinkDir)) {
    const outTilesDir = join(outDir, "tiles");
    await mkdir(outTilesDir, { recursive: true });
    await copyFile(join(sinkDir, "bento.css"), join(outDir, "bento.css"));

    for (const file of tileCssFiles) {
      await copyFile(join(sinkDir, "tiles", file), join(outTilesDir, file));
    }

    await writeFile(join(outDir, ".nojekyll"), "");
  }
};

if (import.meta.main) {
  const outIdx = process.argv.indexOf("--out");

  const outDir =
    outIdx !== -1 && process.argv[outIdx + 1]
      ? resolve(process.argv[outIdx + 1])
      : sinkDir;

  await buildSink(outDir);
}
