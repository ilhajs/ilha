// @jsxImportSource ilha
import { http } from "@inertiajs/core";
import type {
  HttpRequestConfig,
  HttpResponse,
  Page,
  PageProps,
} from "@inertiajs/core";

export { router } from "@inertiajs/core";

export interface FakePage {
  readonly component: string;
  readonly props?: PageProps;
  readonly url?: string;
  readonly scrollProps?: Page["scrollProps"];
}

export type FakePages = Readonly<Record<string, FakePage>>;

export type FakeStatus = Readonly<Record<string, number>>;

const toResponse = (
  page: FakePage,
  url: string,
  status = 200
): HttpResponse => ({
  data: JSON.stringify({
    clearHistory: false,
    component: page.component,
    encryptHistory: false,
    flash: {},
    props: { errors: {}, ...page.props },
    rememberedState: {},
    rescuedProps: [],
    scrollProps: page.scrollProps ?? {},
    url,
    version: null,
  }),
  headers: { "content-type": "application/json", "x-inertia": "true" },
  status,
});

/** Answer every Inertia request from `pages` through core's `http` option. */
export const fakeHttp = (
  pages: FakePages,
  errors: FakeStatus = {},
  onRequest?: (config: HttpRequestConfig) => void,
  latency = 0
): void => {
  http.setClient({
    request: async (config: HttpRequestConfig): Promise<HttpResponse> => {
      onRequest?.(config);

      if (latency > 0) {
        await Bun.sleep(latency);
      }

      const url = new URL(config.url, "http://localhost");
      const page = pages[url.pathname];

      if (!page) {
        return { data: "not found", headers: {}, status: 404 };
      }

      return toResponse(
        page,
        url.pathname + url.search,
        errors[url.pathname] ?? 200
      );
    },
  });
};

export const testPage = (
  component: string,
  props: PageProps = {},
  url = "/",
  scrollProps: Page["scrollProps"] = {}
): Page => {
  // SAFETY: the fake carries exactly the fields the tests read back.
  const page = {
    component,
    encryptHistory: false,
    flash: {},
    props: { errors: {}, ...props },
    rememberedState: {},
    rescuedProps: [],
    scrollProps,
    url,
    version: "1",
  } as Page;

  return page;
};

/** Move happy-dom to `url`; it starts at `about:blank`. */
export const setLocation = (url: string): void => {
  // SAFETY: the happy-dom preload installs `happyDOM` on the global scope.
  const scope = globalThis as { happyDOM?: { setURL: (next: string) => void } };

  scope.happyDOM?.setURL(url);
};

/** Seed `#app` with a first-visit document, like a backend would. */
export const seedDocument = (page: Page, id = "app"): void => {
  const json = JSON.stringify(page)
    .replaceAll("/", "\\/")
    .replaceAll("<", "\\u003c");

  document.body.innerHTML =
    `<script data-page="${id}" type="application/json">${json}</` +
    `script><div id="${id}"></div>`;
};

/** Let atoms update, paints land, and mocked requests settle. */
export const settle = (): Promise<void> => Bun.sleep(30);

export const currentPath = (): string =>
  window.location.pathname + window.location.search + window.location.hash;
