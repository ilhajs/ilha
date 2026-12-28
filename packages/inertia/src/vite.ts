import inertia from "@inertiajs/vite";
import type { FrameworkConfig, InertiaSSROptions } from "@inertiajs/vite";
import type { Plugin } from "vite";

export type { FrameworkConfig } from "@inertiajs/vite";

export interface IlhaInertiaViteOptions {
  /** SSR setup. A path names the entry; `false` disables SSR. Auto-detected when unset. */
  readonly ssr?: string | false | InertiaSSROptions;
}

const ilhaFramework: FrameworkConfig = {
  extensions: [".tsx", ".jsx"],
  extractDefault: true,
  package: "@ilha/inertia",
  ssr: (configureCall, options) => `
import createServer from '@ilha/inertia/server'

const renderPromise = ${configureCall}

renderPromise.catch((error) => console.error(error))

const renderPage = async (page) => {
  const render = await renderPromise

  return render(page)
}

if (import.meta.env.PROD) {
  createServer(renderPage${options})
}

export default renderPage
`,
};

/**
 * Set up `@inertiajs/vite` with the ilha framework config. Enables
 * `createInertiaApp({ pages })` page resolution, dev SSR at `/__inertia_ssr`,
 * and SSR builds with one line in `vite.config.ts`.
 */
export const ilhaInertia = (options: IlhaInertiaViteOptions = {}): Plugin =>
  inertia({ frameworks: ilhaFramework, ssr: options.ssr });

export default ilhaInertia;
