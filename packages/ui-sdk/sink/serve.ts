import { watch } from "node:fs";
import { dirname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { buildSink } from "./build.ts";

const sinkDir = import.meta.dirname;
const srcDir = join(sinkDir, "..", "src");
const PORT = Number(process.env.PORT ?? 8151);

/** Rebuild the bundle; debounced so a save burst triggers one build. */
let pending: ReturnType<typeof setTimeout> | null = null;

const rebuild = (): void => {
  if (pending !== null) {
    clearTimeout(pending);
  }

  pending = setTimeout(() => {
    pending = null;
    buildSink().catch((error: unknown) => {
      console.error(error);
    });
  }, 200);
};

await buildSink();

for (const dir of [srcDir, sinkDir]) {
  watch(dir, { recursive: true }, (_event, filename) => {
    if (
      filename !== null &&
      (filename.endsWith("~") ||
        filename === "index.html" ||
        filename === "stylex.css" ||
        filename.startsWith(`fonts${sep}`))
    ) {
      return;
    }

    rebuild();
  });
}

const server = Bun.serve({
  port: PORT,
  async fetch(request) {
    let path = decodeURIComponent(new URL(request.url).pathname);

    if (path === "/") {
      path = "/index.html";
    }

    const safe = normalize(path)
      .replace(/^(\\.\\.[\\/\\\\])+/u, "")
      .replace(/^[/\\\\]+/, "");
    const file = Bun.file(join(sinkDir, ...safe.split("/")));

    if (!(await file.exists()) || safe === "" || safe.endsWith(sep)) {
      return new Response("not found", { status: 404 });
    }

    return new Response(file);
  },
});

// eslint-disable-next-line no-console
console.log(`@ilha/ui-sdk sink: http://localhost:${server.port}/`);
