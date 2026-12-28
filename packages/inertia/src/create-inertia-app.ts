import {
  buildSSRBody,
  config,
  configureLive,
  createHeadManager,
  exposeInterceptors,
  getInitialPageFromDOM,
  http as httpModule,
  resolveServerHead,
  router,
  setupProgress,
} from "@inertiajs/core";
import type {
  CreateInertiaAppOptions,
  HeadManagerTitleCallback,
  HttpClient,
  HttpClientOptions,
  LiveOption,
  Page,
  ProgressOptions,
  ServerHeadOption,
} from "@inertiajs/core";
import { mount, renderToString } from "ilha";

import { createPageRoot, resetLayoutProps, resolvePageComponent } from "./app";
import type {
  InertiaAppLayout,
  InertiaPageComponent,
  InertiaResolve,
} from "./types";

export interface InertiaAppOptions {
  /** Find the component of a page. */
  readonly resolve?: InertiaResolve;
  /** Where the pages are; `@ilha/inertia/vite` turns it into `resolve`. */
  readonly pages?: CreateInertiaAppOptions<never, never, never, never>["pages"];
  /** The layout of pages that have none of their own. */
  readonly layout?: InertiaAppLayout;
  /** Make the document title from the title of a page. */
  readonly title?: HeadManagerTitleCallback;
  /** Id of the element the app mounts in. Default `app`. */
  readonly id?: string;
  /** The first page; read from the document when unset. */
  readonly page?: Page;
  readonly serverHead?: ServerHeadOption;
  readonly progress?: ProgressOptions | false;
  readonly defaults?: Parameters<typeof config.replace>[0];
  readonly http?: HttpClient | HttpClientOptions;
  readonly live?: LiveOption;
  readonly dev?: boolean;
}

/** Render a page object to HTML; pass it to `createServer`. */
export type InertiaRenderFunction = (
  page: Page
) => Promise<{ head: string[]; body: string }>;

/** Longest a visit waits for the DOM before it goes on. */
const PAINT_TIMEOUT_MS = 1000;

const noop = (): void => undefined;

/** Fill in what a backend may leave out; core does so only on later visits. */
const completePage = (page: Page): Page => ({
  ...page,
  flash: page.flash ?? {},
  props: { ...page.props, errors: page.props.errors ?? {} },
  rescuedProps: page.rescuedProps ?? [],
});

type LoadComponent = (
  name: string,
  page?: Page
) => Promise<InertiaPageComponent>;

const componentLoader =
  (resolve: InertiaResolve | undefined): LoadComponent =>
  async (name, page) => {
    if (!resolve) {
      throw new Error(
        "createInertiaApp: set `resolve`, or `pages` with the plugin from @ilha/inertia/vite."
      );
    }

    return resolvePageComponent(await resolve(name, page));
  };

const createRenderFunction =
  (
    load: LoadComponent,
    { id = "app", layout, serverHead, title = String }: InertiaAppOptions
  ): InertiaRenderFunction =>
  async (rawPage) => {
    const page = completePage(rawPage);
    const component = await load(page.component, page);
    let head: string[] = [];

    const manager = createHeadManager(
      true,
      (text) => title(text, page),
      (elements) => {
        head = elements;
      },
      resolveServerHead(page, serverHead)
    );

    const html = await renderToString(
      createPageRoot({
        read: () => ({
          component,
          head: manager,
          layout,
          page,
          pageKey: page.component,
        }),
      })
    );

    return { body: buildSSRBody(id, page, html), head };
  };

const startBrowserApp = async (
  load: LoadComponent,
  {
    id = "app",
    layout,
    page: givenPage,
    progress = {},
    serverHead,
    title = String,
  }: InertiaAppOptions
): Promise<void> => {
  const el = document.querySelector<HTMLElement>(`#${id}`);
  const firstPage = givenPage ?? getInitialPageFromDOM<Page>(id);

  if (!el || !firstPage) {
    throw new Error(
      `createInertiaApp: the document has no element #${id}, or no page object for it.`
    );
  }

  let page = completePage(firstPage);
  let pageKey = page.component;
  let navigations = 0;
  let rerender = noop;
  const paintWaiters: (() => void)[] = [];

  /** Rerender the page and resolve once the DOM shows it. */
  const repaint = async (): Promise<void> => {
    const { promise, resolve } = Promise.withResolvers<null>();
    const timer = setTimeout(resolve, PAINT_TIMEOUT_MS, null);

    paintWaiters.push(() => {
      clearTimeout(timer);
      resolve(null);
    });
    rerender();
    await promise;
  };

  let [component] = await Promise.all([
    load(page.component, page),
    router.decryptHistory().catch(noop),
  ]);

  const head = createHeadManager(
    false,
    (text) => title(text, page),
    noop,
    resolveServerHead(page, serverHead)
  );

  router.init<InertiaPageComponent>({
    initialPage: page,
    onFlash: (flash) => {
      page = { ...page, flash };
      rerender();
    },
    resolveComponent: load,
    // Resolves after paint, so scrolling and view transitions see the new page.
    swapComponent: async ({
      component: nextComponent,
      page: nextPage,
      preserveState,
    }) => {
      if (!preserveState) {
        resetLayoutProps();
        navigations += 1;
        pageKey = `${nextPage.component}#${String(navigations)}`;
      }

      component = nextComponent;
      page = completePage(nextPage);
      await repaint();
    },
  });

  // What the server rendered brings its own host for ilha to take over.
  const rendered = Object.hasOwn(el.dataset, "serverRendered")
    ? el.querySelector(":scope > [data-ilha]")
    : null;

  mount(
    rendered ?? el,
    createPageRoot({
      connect: (next) => {
        rerender = next;
      },
      read: () => ({ component, head, layout, page, pageKey }),
    }),
    {
      hydrate: rendered !== null,
      onIdle: () => {
        for (const painted of paintWaiters.splice(0)) {
          painted();
        }
      },
    }
  );

  if (serverHead) {
    const syncHead = (event: { detail: { page: Page } }): void => {
      head.updateServerHead(resolveServerHead(event.detail.page, serverHead));
    };

    router.on("navigate", syncHead);
    router.on("clientVisit", syncHead);
  }

  if (progress) {
    setupProgress(progress);
  }
};

/**
 * Start the Inertia app. In the browser it mounts the page of the document
 * into `#app`, or hydrates it when the server rendered it. On the server it
 * returns the function that renders pages.
 */
export const createInertiaApp = async (
  options: InertiaAppOptions = {}
): Promise<InertiaRenderFunction | undefined> => {
  const {
    defaults = {},
    dev = Boolean(import.meta.env?.DEV),
    http,
    live,
    resolve,
  } = options;

  config.replace(defaults);

  if (http) {
    httpModule.setClient(http);
  }

  if (live) {
    configureLive(live);
  }

  if (dev) {
    exposeInterceptors();
  }

  const load = componentLoader(resolve);

  if (globalThis.window === undefined) {
    return createRenderFunction(load, options);
  }

  await startBrowserApp(load, options);

  return undefined;
};
