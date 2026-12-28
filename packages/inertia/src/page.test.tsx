// @jsxImportSource ilha
import { afterEach, describe, expect, it } from "bun:test";

import { createHeadManager, router } from "@inertiajs/core";
import type { HttpRequestConfig, Page, PageProps } from "@inertiajs/core";
import { mount, renderToString, atom } from "ilha";
import type { View } from "ilha";
import { render, renderHtml } from "ilha/test";

import { createPageRoot } from "./app";
import { HeadContext, PageContext } from "./context";
import { createInertiaApp } from "./create-inertia-app";
import {
  Deferred,
  InfiniteScroll,
  usePoll,
  usePrefetch,
  WhenMounted,
  WhenVisible,
} from "./extras";
import type { UsePollResult } from "./extras";
import { useRemember } from "./form";
import { Head } from "./head";
import {
  fakeHttp,
  seedDocument,
  setLocation,
  settle,
  testPage,
} from "./test-helpers";
import { usePage, useProp } from "./use-page";

interface OpenOptions {
  readonly latency?: number;
  readonly props?: PageProps;
  readonly scrollProps?: Page["scrollProps"];
  readonly status?: number;
}

const Bad = (): View => {
  usePage();

  return <p>bad</p>;
};

const Counter = (props: PageProps): View => {
  const count = atom(Number(props.start ?? 3));

  return (
    <button
      type="button"
      class="count"
      onclick={() => count.update((n) => n + 1)}
    >
      count {count()}
    </button>
  );
};

const Stats = (): View => {
  const page = usePage<{ stats?: { visits: number } }>();

  return (
    <Deferred data="stats" fallback={<p class="loading">loading</p>}>
      <p class="stats">visits {page.props.stats?.visits}</p>
    </Deferred>
  );
};

const dashboardResolve = () => ({ default: Stats });

interface WriteBox {
  write: ((value: string) => void) | null;
}

const writeBox: WriteBox = { write: null };

const RememberComp = (): View => {
  const [value, setValue] = useRemember("a", "ilha-test-key");

  writeBox.write = setValue;

  return <p class="value">{value}</p>;
};

interface PollBox {
  current: UsePollResult | null;
}

const pollBox: PollBox = { current: null };

const PollComp = (): View => {
  const poll = usePoll(60_000, {}, { autoStart: false });

  pollBox.current = poll;

  return <p class="polling">{String(poll.polling)}</p>;
};

const noopCollect = (): void => undefined;

const PrefetchComp = (): View => {
  const prefetch = usePrefetch();

  return <p class="prefetched">{String(prefetch.isPrefetched)}</p>;
};

const MountedComp = (): View => (
  <WhenMounted fallback={<p class="off">off</p>}>
    <p class="on">on</p>
  </WhenMounted>
);

const VisibleComp = (): View => (
  <PageContext.Provider value={testPage("probe", {}, "/probe")}>
    <WhenVisible data="stats" fallback={<p class="loading">loading</p>}>
      <p class="stats">ready</p>
    </WhenVisible>
  </PageContext.Provider>
);

const PropComp = (): View => {
  const stats = useProp<{ visits: number }>("stats");

  return (
    <main>
      <span class="loading">{String(stats.loading)}</span>
      <span class="visits">{String(stats.value?.visits ?? "none")}</span>
    </main>
  );
};

const Waiting = (): View => (
  <WhenVisible data="stats" fallback={<p class="off">waiting</p>}>
    <p class="on">ready</p>
  </WhenVisible>
);

const NextButton = ({ fetch }: { fetch: () => void }): View => (
  <button type="button" class="next" onclick={fetch}>
    more
  </button>
);

const FeedComp = (): View => {
  const page = usePage<{ items: { id: number }[] }>();

  return (
    <InfiniteScroll data="items">
      <ul>
        {page.props.items.map((item) => (
          <li>{item.id}</li>
        ))}
      </ul>
    </InfiniteScroll>
  );
};

let closePage = noopCollect;

/** The page, until the test is over: an app has no end of its own. */
const closable = (Page: () => View) => (): View => {
  const isOpen = atom(true);

  closePage = () => {
    isOpen.set(false);
  };

  return isOpen() ? <Page /> : null;
};

afterEach(async () => {
  closePage();
  closePage = noopCollect;
  await settle();
  document.body.innerHTML = "";
  writeBox.write = null;
  pollBox.current = null;

  for (const el of document.head.querySelectorAll("[data-inertia]")) {
    el.remove();
  }
});

describe("usePage", () => {
  it("throws outside an Inertia page", async () => {
    const ui = render(Bad);

    await ui.settled();

    expect(ui.errors.map((error) => error.message).join("\n")).toMatch(
      "must be used inside an Inertia page"
    );
    ui.unmount();
  });
});

describe("Head on the server", () => {
  it("collects title and meta through the head manager", async () => {
    // SAFETY: the test toggles the global the adapter reads for SSR detection.
    const scope = globalThis as { window?: unknown };
    const realWindow = scope.window;

    scope.window = undefined;

    try {
      let collected: string[] = [];

      const manager = createHeadManager(
        true,
        (title) => title,
        (elements) => {
          collected = elements;
        }
      );

      const page = testPage("titled", {}, "/titled");

      const html = await renderToString(() => (
        <PageContext.Provider value={page}>
          <HeadContext.Provider value={manager}>
            <Head title="About us">
              <meta name="description" content="about page" />
            </Head>
            <main>
              <h1>titled</h1>
            </main>
          </HeadContext.Provider>
        </PageContext.Provider>
      ));

      expect(html).toContain("<h1>titled</h1>");
      expect(collected.join("\n")).toContain("<title");
      expect(collected.join("\n")).toContain("About us");
      expect(collected.join("\n")).toContain('name="description"');
    } finally {
      scope.window = realWindow;
    }
  });
});

describe("hydration", () => {
  it("adopts server HTML without a mismatch warning and keeps events working", async () => {
    const warnings: string[] = [];
    const { warn } = console;

    console.warn = (...args: unknown[]): void => {
      warnings.push(args.map(String).join(" "));
    };

    try {
      const page = testPage("counter", { start: 3 }, "/counter");

      const Root = createPageRoot({
        read: () => ({
          component: Counter,
          head: createHeadManager(true, (title) => title, noopCollect),
          layout: undefined,
          page,
          pageKey: page.component,
        }),
      });

      const html = await renderToString(Root);

      const json = JSON.stringify(page)
        .replaceAll("/", "\\/")
        .replaceAll("<", "\\u003c");

      document.body.innerHTML =
        `<script data-page="app" type="application/json">${json}</` +
        `script><div data-server-rendered="true" id="app">${html}</div>`;

      const host =
        document.querySelector("#app > [data-ilha]") ??
        document.querySelector("#app");

      if (host) {
        mount(host, Root, { hydrate: true });
      }

      await settle();

      expect(warnings.join("\n")).not.toContain("ILHA006");

      document.querySelector<HTMLButtonElement>(".count")?.click();
      await settle();

      expect(document.querySelector(".count")?.textContent).toContain("4");
    } finally {
      console.warn = warn;
    }
  });
});

describe("Deferred", () => {
  it("shows the fallback first and the children once the props arrive", async () => {
    setLocation("http://localhost/dashboard");
    seedDocument(testPage("dashboard", {}, "/dashboard"));
    fakeHttp({
      "/dashboard": { component: "dashboard", props: { stats: { visits: 9 } } },
    });

    await createInertiaApp({ resolve: dashboardResolve });
    await settle();

    expect(document.querySelector(".loading")?.textContent).toBe("loading");

    router.reload({ only: ["stats"] });
    await settle();
    await settle();

    expect(document.querySelector(".stats")?.textContent).toContain("9");
  });
});

describe("remember and polls", () => {
  it("remembers state under a key", async () => {
    setLocation("http://localhost/");
    seedDocument(testPage("home", {}, "/"));

    fakeHttp({});
    await createInertiaApp({ resolve: () => ({ default: RememberComp }) });
    await settle();

    expect(document.querySelector(".value")?.textContent).toBe("a");

    writeBox.write?.("b");
    await settle();

    expect(router.restore("ilha-test-key")).toBe("b");
    expect(document.querySelector(".value")?.textContent).toBe("b");
  });

  it("starts and stops a poll", async () => {
    setLocation("http://localhost/");
    seedDocument(testPage("home", {}, "/"));

    fakeHttp({});
    await createInertiaApp({ resolve: () => ({ default: PollComp }) });
    await settle();

    expect(document.querySelector(".polling")?.textContent).toBe("false");

    pollBox.current?.start();
    await settle();

    expect(document.querySelector(".polling")?.textContent).toBe("true");

    pollBox.current?.stop();
    await settle();

    expect(document.querySelector(".polling")?.textContent).toBe("false");
  });

  it("reports prefetch state for the current url", async () => {
    setLocation("http://localhost/");
    seedDocument(testPage("home", {}, "/"));

    fakeHttp({});
    await createInertiaApp({ resolve: () => ({ default: PrefetchComp }) });
    await settle();

    expect(document.querySelector(".prefetched")?.textContent).toBe("false");
  });

  it("renders only on the client with WhenMounted", async () => {
    setLocation("http://localhost/");
    seedDocument(testPage("home", {}, "/"));

    fakeHttp({});
    await createInertiaApp({ resolve: () => ({ default: MountedComp }) });
    await settle();

    expect(document.querySelector(".on")?.textContent).toBe("on");
    expect(document.querySelector(".off")).toBeNull();
  });
});

// The server and client harnesses serialize `style` differently; the shell is
// what the equality tests compare.
const normaliseShell = (html: string): string =>
  html.replaceAll("display: contents;", "display:contents");

const serverRender = async (component: () => View): Promise<string> => {
  // SAFETY: the test toggles the global the adapter reads for SSR detection.
  const scope = globalThis as { window?: unknown };
  const realWindow = scope.window;

  scope.window = undefined;

  try {
    return await renderHtml(component);
  } finally {
    scope.window = realWindow;
  }
};

describe("WhenMounted", () => {
  it("matches the server output on the first client paint", async () => {
    const serverHtml = await serverRender(MountedComp);

    expect(serverHtml).toContain("off");
    expect(serverHtml).not.toContain(">on<");

    const ui = render(MountedComp);

    // Microtasks flush the mount paint; the swap timer is still pending.
    await Promise.resolve();
    await Promise.resolve();

    const firstPaint = normaliseShell(ui.html());

    expect(firstPaint).toContain("off");
    expect(firstPaint).not.toContain(">on<");
    expect(normaliseShell(serverHtml)).toContain(firstPaint);

    // The swap timer is a macrotask; it fires after the mount paint above.
    await Bun.sleep(10);
    await ui.settled();

    expect(ui.html()).toContain(">on<");
    ui.unmount();
  });
});

/** A viewport that shows every element, and says so later as browsers do. */
class SeesEverything extends IntersectionObserver {
  static readonly #live = new Set<SeesEverything>();

  /** Every watched element leaves the view and comes back. */
  static enterAgain(): void {
    for (const observer of SeesEverything.#live) {
      for (const target of observer.#targets) {
        observer.#report(target);
      }
    }
  }

  readonly #fire: IntersectionObserverCallback;
  readonly #targets = new Set<Element>();

  constructor(fire: IntersectionObserverCallback) {
    super(fire);
    this.#fire = fire;
  }

  #report(target: Element): void {
    // SAFETY: core and WhenVisible read only these two fields.
    const entry = { isIntersecting: true, target } as IntersectionObserverEntry;
    setTimeout(this.#fire, 0, [entry], this);
  }

  override observe(target: Element): void {
    SeesEverything.#live.add(this);
    this.#targets.add(target);
    this.#report(target);
  }

  override disconnect(): void {
    this.#targets.clear();
    SeesEverything.#live.delete(this);
  }
}

/** Run with every element in view. */
const withViewport = async (body: () => Promise<void>): Promise<void> => {
  const RealObserver = globalThis.IntersectionObserver;
  globalThis.IntersectionObserver = SeesEverything;

  try {
    await body();
  } finally {
    globalThis.IntersectionObserver = RealObserver;
  }
};

/** Mount one page; `answer` is what the server says to each request. */
const open = async (
  Page: () => View,
  { latency = 0, props = {}, scrollProps = {}, status = 200 }: OpenOptions = {}
): Promise<HttpRequestConfig[]> => {
  const requests: HttpRequestConfig[] = [];

  closePage();
  await settle();
  setLocation("http://localhost/probe?tab=1");
  seedDocument(testPage("probe", {}, "/probe?tab=1", scrollProps));
  fakeHttp(
    { "/probe": { component: "probe", props } },
    { "/probe": status },
    (config) => {
      requests.push(config);
    },
    latency
  );
  const page = { default: closable(Page) };
  await createInertiaApp({ resolve: () => page });
  await settle();
  await settle();

  return requests;
};

const partialOf = (config: HttpRequestConfig | undefined): string =>
  String(config?.headers?.["X-Inertia-Partial-Data"]);

describe("WhenVisible", () => {
  it("renders the same shell on the server and the first client paint", async () => {
    const serverHtml = await serverRender(VisibleComp);

    expect(serverHtml).toContain("loading");
    expect(serverHtml).not.toContain("ready");

    const ui = render(VisibleComp);

    // Microtasks flush the mount paint; the real observer never intersects.
    await Promise.resolve();
    await Promise.resolve();

    const firstPaint = normaliseShell(ui.html());

    expect(firstPaint).toContain("loading");
    expect(firstPaint).not.toContain("ready");
    expect(normaliseShell(serverHtml)).toContain(firstPaint);

    await ui.settled();

    expect(ui.html()).toContain("loading");
    expect(ui.html()).not.toContain("ready");
    ui.unmount();
  });
});

describe("WhenVisible in view", () => {
  it("shows its children only when the props are there", async () => {
    await withViewport(async () => {
      const failed = await open(Waiting, {
        props: { errors: { stats: "Down." } },
      });

      expect(partialOf(failed[0])).toBe("stats");
      expect(document.querySelector(".on")).toBeNull();
      expect(document.querySelector(".off")).not.toBeNull();

      await open(Waiting, { props: { stats: 1 } });

      expect(document.querySelector(".on")).not.toBeNull();
    });
  });

  it("loads what params ask for, without data", async () => {
    await withViewport(async () => {
      const requests = await open(
        () => (
          <WhenVisible params={{ only: ["stats"] }}>
            <p class="on">ready</p>
          </WhenVisible>
        ),
        { props: { stats: 1 } }
      );

      expect(requests.map(partialOf)).toEqual(["stats"]);
      expect(document.querySelector(".on")).not.toBeNull();
    });
  });

  it("loads other props when data changes", async () => {
    await withViewport(async () => {
      let show: (data: string) => void = noopCollect;

      const requests = await open(
        () => {
          const data = atom("stats");
          show = (next) => {
            data.set(next);
          };

          return (
            <WhenVisible data={data()} fallback={<p class="off">waiting</p>}>
              <p class="on">{data()}</p>
            </WhenVisible>
          );
        },
        { props: { stats: 1 } }
      );

      expect(document.querySelector(".on")?.textContent).toBe("stats");

      show("users");
      await settle();

      expect(document.querySelector(".on")).toBeNull();
      expect(requests.map(partialOf)).toEqual(["stats", "users"]);
    });
  });

  it("loads other props when data changes during a reload", async () => {
    await withViewport(async () => {
      let show: (data: string) => void = noopCollect;

      const requests = await open(
        () => {
          const data = atom("stats");
          show = (next) => {
            data.set(next);
          };

          return (
            <WhenVisible data={data()} fallback={<p class="off">waiting</p>}>
              <p class="on">{data()}</p>
            </WhenVisible>
          );
        },
        { latency: 100, props: { stats: 1 } }
      );

      show("users");
      await Bun.sleep(150);

      expect(document.querySelector(".on")).toBeNull();
      expect(requests.map(partialOf)).toEqual(["stats", "users"]);
    });
  });

  it("loads on a later entry what onBefore rejected, and with always each time", async () => {
    await withViewport(async () => {
      let isAllowed = false;

      const requests = await open(
        () => (
          <WhenVisible
            always
            data="stats"
            params={{ onBefore: () => isAllowed }}
            fallback="waiting"
          >
            {({ fetching }) => <p class="on">{String(fetching)}</p>}
          </WhenVisible>
        ),
        { props: { stats: 1 } }
      );

      expect(requests).toHaveLength(0);
      expect(document.body.textContent).toContain("waiting");

      isAllowed = true;
      SeesEverything.enterAgain();
      await settle();

      expect(document.querySelector(".on")?.textContent).toBe("false");
      expect(requests).toHaveLength(1);

      SeesEverything.enterAgain();
      await settle();

      expect(requests).toHaveLength(2);
    });
  });

  it("does not ask again and again for what fails", async () => {
    await withViewport(async () => {
      const requests = await open(Waiting);

      expect(requests).toHaveLength(1);

      SeesEverything.enterAgain();
      await settle();

      expect(requests).toHaveLength(2);
    });
  });
});

describe("usePrefetch", () => {
  it("is about the whole URL, and the one the visitor is on", async () => {
    await open(PrefetchComp, { props: {} });
    router.prefetch("/probe?tab=2", {}, { cacheFor: 60_000 });
    await settle();

    expect(document.querySelector(".prefetched")?.textContent).toBe("false");

    router.visit("/probe?tab=2", { preserveState: true });
    await settle();
    await settle();

    expect(window.location.search).toBe("?tab=2");
    expect(document.querySelector(".prefetched")?.textContent).toBe("true");

    // Learned while away: what was known of the first URL is out of date.
    router.prefetch("/probe?tab=1", {}, { cacheFor: 60_000 });
    await settle();
    router.visit("/probe?tab=1", { preserveState: true });
    await settle();
    await settle();

    expect(window.location.search).toBe("?tab=1");
    expect(document.querySelector(".prefetched")?.textContent).toBe("true");
    router.flushAll();
  });
});

describe("useProp", () => {
  it("tracks loading while a deferred reload fills the prop", async () => {
    setLocation("http://localhost/");
    seedDocument(testPage("home", {}, "/"));

    fakeHttp(
      { "/": { component: "home", props: { stats: { visits: 7 } } } },
      {},
      undefined,
      60
    );
    await createInertiaApp({ resolve: () => ({ default: PropComp }) });
    await settle();

    expect(document.querySelector(".visits")?.textContent).toBe("none");

    router.reload({ only: ["stats"] });

    await Bun.sleep(30);

    expect(document.querySelector(".loading")?.textContent).toBe("true");

    await settle();
    await settle();

    expect(document.querySelector(".visits")?.textContent).toBe("7");
    expect(document.querySelector(".loading")?.textContent).toBe("false");
  });
});

describe("InfiniteScroll", () => {
  it("fetches the next page when the sentinel scrolls into view", async () => {
    const RealObserver = globalThis.IntersectionObserver;

    globalThis.IntersectionObserver = SeesEverything;

    try {
      setLocation("http://localhost/feed");
      seedDocument(
        testPage("feed", { items: [{ id: 1 }] }, "/feed", {
          items: {
            currentPage: 1,
            nextPage: 2,
            pageName: "items",
            previousPage: null,
            reset: false,
          },
        })
      );

      const requests: HttpRequestConfig[] = [];

      fakeHttp(
        {
          "/feed": {
            component: "feed",
            props: { items: [{ id: 1 }, { id: 2 }] },
            scrollProps: {
              items: {
                currentPage: 2,
                nextPage: null,
                pageName: "items",
                previousPage: null,
                reset: false,
              },
            },
          },
        },
        {},
        (config) => {
          requests.push(config);
        }
      );

      const page = { default: closable(FeedComp) };
      await createInertiaApp({ resolve: () => page });
      await settle();
      await settle();

      const partial = requests.filter(
        (config) => config.headers?.["X-Inertia-Partial-Data"] === "items"
      );

      expect(partial.length).toBe(1);
      expect(document.querySelectorAll("li").length).toBe(2);
    } finally {
      globalThis.IntersectionObserver = RealObserver;
    }
  });

  it("starts anew with another list, and stops when it goes", async () => {
    await withViewport(async () => {
      let show: (data: string | null) => void = noopCollect;

      const more = {
        currentPage: 1,
        nextPage: 2,
        pageName: "page",
        previousPage: null,
        reset: false,
      };

      const requests = await open(
        () => {
          const data = atom<string | null>("posts");
          show = (next) => {
            data.set(next);
          };

          const name = data();

          return name === null ? null : (
            <InfiniteScroll data={name} manual next={NextButton} />
          );
        },
        { scrollProps: { comments: more, posts: more } }
      );

      show("comments");
      await settle();
      document.querySelector<HTMLButtonElement>(".next")?.click();
      await settle();

      expect(requests.map(partialOf)).toEqual(["comments"]);

      show(null);
      await settle();

      expect(document.querySelector(".next")).toBeNull();
    });
  });

  it("loads by itself once it is no longer manual", async () => {
    await withViewport(async () => {
      let setManual: (manual: boolean) => void = noopCollect;

      const requests = await open(
        () => {
          const isManual = atom(true);
          setManual = (manual) => {
            isManual.set(manual);
          };

          return <InfiniteScroll data="posts" manual={isManual()} />;
        },
        {
          scrollProps: {
            posts: {
              currentPage: 1,
              nextPage: 2,
              pageName: "page",
              previousPage: null,
              reset: false,
            },
          },
        }
      );

      expect(requests.length).toBe(0);

      setManual(false);
      await settle();
      await settle();

      expect(partialOf(requests[0])).toBe("posts");

      setManual(true);
      await settle();
      const before = requests.length;
      SeesEverything.enterAgain();
      await settle();

      expect(requests.length).toBe(before);
    });
  });

  it("follows marks and a list that the page has itself", async () => {
    await withViewport(async () => {
      const requests = await open(
        () => (
          <main>
            <i id="top" />
            <InfiniteScroll
              data="posts"
              startElement="#top"
              endElement="#bottom"
              itemsElement="#list"
            >
              <ul id="list">
                <li>1</li>
              </ul>
            </InfiniteScroll>
            <i id="bottom" />
          </main>
        ),
        {
          scrollProps: {
            posts: {
              currentPage: 1,
              nextPage: 2,
              pageName: "page",
              previousPage: null,
              reset: false,
            },
          },
        }
      );

      expect(partialOf(requests[0])).toBe("posts");
      expect(
        document.querySelector<HTMLElement>("#list li")?.dataset
          .infiniteScrollPage
      ).toBe("1");
    });
  });
});
