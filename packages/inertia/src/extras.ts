import {
  getScrollableParent,
  isSameUrlWithoutQueryOrHash,
  partialReloadRequestsSomeProps,
  router,
  useInfiniteScroll,
} from "@inertiajs/core";
import type {
  InfiniteScrollActionSlotProps,
  InfiniteScrollComponentBaseProps,
  InfiniteScrollSlotProps,
  PollOptions,
  ReloadOptions,
  VisitOptions,
} from "@inertiajs/core";
import { atom, context, h, watch } from "ilha";
import type { View } from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import { PageContext } from "./context";
import { usePage } from "./use-page";
import { browserRef, hasPath } from "./utils";

const isSlotFn = <P>(
  slot: View | ((props: P) => View)
): slot is (props: P) => View => typeof slot === "function";

export const runSlot = <P>(
  slot: View | ((props: P) => View),
  props: P
): View => {
  if (isSlotFn(slot)) {
    return slot(props);
  }

  if (Array.isArray(slot)) {
    return slot.map((item) => runSlot(item, props));
  }

  // SAFETY: slots that are not functions are views; components never reach slots.
  const view = slot as View;

  return view;
};

const keysOf = (data: string | readonly string[] | undefined): string[] => {
  if (data === undefined) {
    return [];
  }

  if (Array.isArray(data)) {
    return [...data];
  }

  // SAFETY: data is a single key once the array check above fails.
  return [data as string];
};

export interface DeferredProps {
  readonly data: string | readonly string[];
  readonly fallback: View | (() => View);
  readonly rescue?: View | ((props: { reloading: boolean }) => View);
  readonly children: View | ((props: { reloading: boolean }) => View);
}

/**
 * Render `children` once every `data` prop arrives; `fallback` until then.
 * Deferred props load through a partial reload of the current page.
 */
export const Deferred = ({
  children,
  data,
  fallback,
  rescue,
}: DeferredProps): View => {
  const keys = keysOf(data);
  const page = usePage();
  const reloading = atom(false);
  const active = atom.lazy(() => new Set<unknown>(), { snapshot: false });
  const latest = atom.lazy(() => ({ keys }), { snapshot: false });

  latest().keys = keys;

  const defined = keys.every((key) => hasPath(page.props, key));
  const rescued = keys.some((key) => page.rescuedProps.includes(key));

  watch.once(() => {
    const onStart = router.on("start", (event) => {
      const { visit } = event.detail;

      if (
        visit.preserveState === true &&
        globalThis.window !== undefined &&
        isSameUrlWithoutQueryOrHash(visit.url, window.location) &&
        partialReloadRequestsSomeProps(visit, latest().keys)
      ) {
        active().add(visit);
        reloading.set(true);
      }
    });

    const onFinish = router.on("finish", (event) => {
      if (active().delete(event.detail.visit)) {
        reloading.set(active().size > 0);
      }
    });

    return () => {
      onStart();
      onFinish();
      active().clear();
    };
  });

  if (defined && !rescued) {
    return runSlot(children, { reloading: reloading() });
  }

  if (rescued && rescue !== undefined) {
    return runSlot(rescue, { reloading: reloading() });
  }

  return runSlot(fallback, { reloading: reloading() });
};

export interface WhenVisibleProps {
  /** The props to load. Default: those of `params.only`. */
  readonly data?: string | readonly string[];
  readonly params?: ReloadOptions;
  readonly buffer?: number;
  readonly as?: string;
  readonly always?: boolean;
  readonly fallback?: View | (() => View);
  readonly children: View | ((props: { fetching: boolean }) => View);
}

/**
 * Load `data` with a partial reload when the element scrolls into view, then
 * render `children`. `fallback` shows until the props arrive.
 */
export const WhenVisible = ({
  always = false,
  as = "div",
  buffer = 0,
  children,
  data,
  fallback = null,
  params,
}: WhenVisibleProps): View => {
  const page = usePage();
  const keys = keysOf(data ?? params?.only);
  const name = keys.join("\n");
  // Which props these are about, as `data` may change while a reload runs.
  const fetching = atom<string | null>(null);
  // Only for a reload of the whole page, which names no props.
  const answered = atom<string | null>(null);

  const loaded =
    keys.length > 0
      ? keys.every((key) => hasPath(page.props, key))
      : answered() === name;

  const load = (): void => {
    if (fetching() === name || (loaded && !always)) {
      return;
    }

    router.reload({
      preserveErrors: true,
      ...params,
      only: keys,
      onFinish: (visit) => {
        if (visit.completed) {
          answered.set(name);
        }

        fetching.update((current) => (current === name ? null : current));
        params?.onFinish?.(visit);
      },
      // Not before: a visit that `onBefore` rejects never finishes.
      onStart: (visit) => {
        fetching.set(name);
        params?.onStart?.(visit);
      },
    });
  };

  const latest = atom.lazy(() => ({ buffer, load }), { snapshot: false });

  latest().buffer = buffer;
  latest().load = load;

  const watcher = atom.lazy(
    () => {
      let observer: IntersectionObserver | undefined;
      let watched: Element | null = null;

      return {
        // Every render calls this with null and the element again. A new
        // observer reports at once, and would load again without end.
        ref: browserRef((element) => {
          if (element === null || element === watched) {
            return;
          }

          observer?.disconnect();
          watched = element;
          observer = new IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting)) {
                latest().load();
              }
            },
            { rootMargin: `${String(latest().buffer)}px` }
          );
          observer.observe(element);
        }),
        stop: (): void => {
          observer?.disconnect();
        },
      };
    },
    { snapshot: false }
  );

  watch.once(() => () => {
    watcher().stop();
  });

  const view = runSlot(loaded ? children : fallback, {
    fetching: fetching() === name,
  });

  if (loaded && !always) {
    return view;
  }

  // SAFETY: `as` defaults to a div and callers pass tag names only.
  const tag = as as "div";

  // Other props to load need another element, so that the observer reports it.
  return h(tag, { key: name, ref: watcher().ref }, view);
};

/**
 * Render `fallback` on the server and on the first client paint, then swap to
 * `children` once the component mounts.
 */
export const WhenMounted = ({
  children,
  fallback = null,
}: {
  readonly children: View | (() => View);
  readonly fallback?: View | (() => View);
}): View => {
  const mounted = atom(false);

  watch.once(() => {
    if (globalThis.window === undefined) {
      return;
    }

    // Defer past the first paint so it matches the server output.
    const timer = setTimeout(() => {
      mounted.set(true);
    }, 0);

    return () => {
      clearTimeout(timer);
    };
  });

  if (!mounted()) {
    return runSlot(fallback, { fetching: false });
  }

  return runSlot(children, { fetching: false });
};

export interface UsePollResult {
  readonly stop: () => void;
  readonly start: () => void;
  readonly polling: boolean;
}

const callOption = (
  option: ReloadOptions | (() => ReloadOptions)
): ReloadOptions => ("call" in option ? option() : option);

/** Poll the current page. Mirrors the other adapters' `usePoll`. */
export const usePoll = (
  interval: number,
  requestOptions: ReloadOptions | (() => ReloadOptions) = {},
  options: PollOptions = {}
): UsePollResult => {
  const latest = atom.lazy<{ current: ReloadOptions | (() => ReloadOptions) }>(
    () => ({ current: requestOptions }),
    { snapshot: false }
  );

  latest().current = requestOptions;

  const polling = atom(options.autoStart ?? true);
  const requestOf = (): ReloadOptions => callOption(latest().current);

  const poller = atom.lazy<{ current: ReturnType<typeof router.poll> | null }>(
    () => ({ current: null }),
    { snapshot: false }
  );

  watch.once(() => {
    if (globalThis.window === undefined) {
      return;
    }

    poller().current = router.poll(interval, requestOf, {
      ...options,
      autoStart: options.autoStart ?? true,
    });

    return () => {
      poller().current?.destroy();
      poller().current = null;
    };
  });

  return {
    polling: polling(),
    start: () => {
      poller().current?.start();
      polling.set(true);
    },
    stop: () => {
      poller().current?.stop();
      polling.set(false);
    },
  };
};

export interface UsePrefetchResult {
  readonly lastUpdatedAt: number | null;
  readonly isPrefetching: boolean;
  readonly isPrefetched: boolean;
  readonly flush: () => void;
}

const urlHere = (): string =>
  globalThis.window === undefined
    ? ""
    : window.location.pathname + window.location.search;

/** Prefetch state for the current URL. Mirrors the other adapters' `usePrefetch`. */
export const usePrefetch = (options: VisitOptions = {}): UsePrefetchResult => {
  // In a layout this outlives the page, so render again for the next URL.
  context(PageContext)();
  const version = atom(0);
  version();

  const lookUp = (url: string) => {
    const cached = url === "" ? null : router.getCached(url, options);

    return {
      isPrefetched: cached !== null,
      isPrefetching: url !== "" && router.getPrefetching(url, options) !== null,
      lastUpdatedAt: cached?.staleTimestamp ?? null,
      url,
    };
  };

  const held = atom.lazy(() => ({ current: lookUp(urlHere()) }), {
    snapshot: false,
  });

  /** What is known of the current URL; nothing of another one stays. */
  const stateHere = () => {
    const url = urlHere();

    if (held().current.url !== url) {
      held().current = lookUp(url);
    }

    return held().current;
  };

  const learn = (
    { pathname, search }: URL,
    news: Partial<UsePrefetchResult>
  ): void => {
    if (pathname + search === urlHere()) {
      held().current = { ...stateHere(), ...news };
      version.update((current) => current + 1);
    }
  };

  watch.once(() => {
    const onPrefetching = router.on("prefetching", (event) => {
      learn(event.detail.visit.url, { isPrefetching: true });
    });

    const onPrefetched = router.on("prefetched", (event) => {
      learn(event.detail.visit.url, {
        isPrefetched: true,
        isPrefetching: false,
        lastUpdatedAt: event.detail.fetchedAt,
      });
    });

    return () => {
      onPrefetched();
      onPrefetching();
    };
  });

  const { isPrefetched, isPrefetching, lastUpdatedAt } = stateHere();

  return {
    flush: () => {
      router.flush(urlHere(), options);
    },
    isPrefetched,
    isPrefetching,
    lastUpdatedAt,
  };
};

export interface InfiniteScrollProps extends InfiniteScrollComponentBaseProps {
  readonly children?: View | ((props: InfiniteScrollSlotProps) => View);
  readonly previous?: View | ((props: InfiniteScrollActionSlotProps) => View);
  readonly next?: View | ((props: InfiniteScrollActionSlotProps) => View);
  readonly loading?: View | ((props: InfiniteScrollActionSlotProps) => View);
  readonly params?: ReloadOptions;
  readonly startElement?: string;
  readonly endElement?: string;
  readonly itemsElement?: string;
}

type NativeDivProps = Omit<
  JSX.IntrinsicElements["div"],
  keyof InfiniteScrollProps
>;

interface InfiniteRefs {
  start: Element | null;
  end: Element | null;
  items: Element | null;
}

type InfiniteScroller = Partial<ReturnType<typeof useInfiniteScroll>> & {
  /** What the marks core watches were last set by. */
  triggerMode?: string;
};

interface InfiniteFlags {
  readonly loadingPrevious: boolean;
  readonly loadingNext: boolean;
  readonly failedPrevious: boolean;
  readonly failedNext: boolean;
  readonly hasPreviousPage: boolean;
  readonly hasNextPage: boolean;
}

const exposedActions = (
  side: "previous" | "next",
  flags: InfiniteFlags,
  auto: boolean,
  fetch: () => void
): InfiniteScrollActionSlotProps => {
  const loading =
    side === "previous" ? flags.loadingPrevious : flags.loadingNext;

  const failed = side === "previous" ? flags.failedPrevious : flags.failedNext;

  return {
    autoMode: auto,
    failed,
    failedNext: flags.failedNext,
    failedPrevious: flags.failedPrevious,
    fetch,
    hasMore: side === "previous" ? flags.hasPreviousPage : flags.hasNextPage,
    hasNext: flags.hasNextPage,
    hasPrevious: flags.hasPreviousPage,
    loading,
    loadingNext: flags.loadingNext,
    loadingPrevious: flags.loadingPrevious,
    manualMode: !auto,
  };
};

const renderInfiniteParts = ({
  as,
  attributes,
  children,
  endRef,
  flags,
  headerAuto,
  footerAuto,
  loading,
  next,
  onItems,
  previous,
  scroller,
  showEnd,
  showStart,
  startRef,
}: {
  readonly as: string;
  readonly attributes: NativeDivProps;
  readonly children: InfiniteScrollProps["children"];
  readonly endRef: (element: Element | null) => void;
  readonly flags: InfiniteFlags;
  readonly footerAuto: boolean;
  readonly headerAuto: boolean;
  readonly loading: InfiniteScrollProps["loading"];
  readonly next: InfiniteScrollProps["next"];
  readonly onItems: (element: Element | null) => void;
  readonly previous: InfiniteScrollProps["previous"];
  readonly scroller: {
    fetchNext: () => void;
    fetchPrevious: () => void;
  };
  readonly showEnd: boolean;
  readonly showStart: boolean;
  readonly startRef: (element: Element | null) => void;
}): View[] => {
  const shared: InfiniteScrollSlotProps = {
    failed: flags.failedPrevious || flags.failedNext,
    failedNext: flags.failedNext,
    failedPrevious: flags.failedPrevious,
    loading: flags.loadingPrevious || flags.loadingNext,
    loadingNext: flags.loadingNext,
    loadingPrevious: flags.loadingPrevious,
  };

  const startAction = exposedActions(
    "previous",
    flags,
    headerAuto,
    scroller.fetchPrevious
  );

  const endAction = exposedActions(
    "next",
    flags,
    footerAuto,
    scroller.fetchNext
  );

  const startView =
    runSlot(previous ?? null, startAction) ??
    (flags.loadingPrevious ? runSlot(loading ?? null, startAction) : null);

  const endView =
    runSlot(next ?? null, endAction) ??
    (flags.loadingNext ? runSlot(loading ?? null, endAction) : null);

  // SAFETY: `as` is a div tag by default and callers pass tag names; ilha renders custom tags as plain elements.
  const tag = as as "div";

  const items = h(
    tag,
    { ...attributes, ref: onItems },
    runSlot(children ?? null, shared)
  );

  const parts: View[] = [];

  if (showStart) {
    parts.push(h("div", { ref: startRef }, startView));
  }

  parts.push(items);

  if (showEnd) {
    parts.push(h("div", { ref: endRef }, endView));
  }

  return parts;
};

const elementOr = (
  selector: string | undefined,
  own: Element | null
): Element | null =>
  selector === undefined ? own : document.querySelector(selector);

const ScrollArea = (props: InfiniteScrollProps & NativeDivProps): View => {
  const {
    as = "div",
    autoScroll,
    buffer: _buffer,
    children,
    data,
    endElement,
    itemsElement,
    loading,
    manual: _manual,
    manualAfter: _manualAfter,
    next,
    onlyNext = false,
    onlyPrevious = false,
    params: _params,
    preserveUrl: _preserveUrl,
    previous,
    reverse = false,
    startElement,
    ...attributes
  } = props;

  const scrollProp = usePage().scrollProps?.[data];
  const loadingPrevious = atom(false);
  const loadingNext = atom(false);
  const failedPrevious = atom(false);
  const failedNext = atom(false);
  const requestCount = atom(0);
  const hasPreviousPage = atom(Boolean(scrollProp?.previousPage));
  const hasNextPage = atom(Boolean(scrollProp?.nextPage));

  const refs = atom.lazy(
    (): InfiniteRefs => ({ end: null, items: null, start: null }),
    { snapshot: false }
  );

  // Core keeps the callbacks below from the first paint on; they read today's props here.
  const latest = atom.lazy(() => ({ current: props }), { snapshot: false });
  latest().current = props;

  const scroller = atom.lazy((): InfiniteScroller => ({}), { snapshot: false });

  const syncFromManager = (): void => {
    const manager = scroller().dataManager;

    if (manager) {
      requestCount.set(manager.getRequestCount());
      hasPreviousPage.set(manager.hasPrevious());
      hasNextPage.set(manager.hasNext());
    }
  };

  const autoLoadNow = (): boolean => {
    const { manual = false, manualAfter = 0 } = latest().current;

    return !manual && (manualAfter <= 0 || requestCount() < manualAfter);
  };

  /** What decides which marks core has to watch. */
  const triggerMode = (): string =>
    [
      autoLoadNow(),
      latest().current.onlyNext ?? false,
      latest().current.onlyPrevious ?? false,
    ].join(" ");

  const setTriggers = (): void => {
    const { elementManager } = scroller();

    if (!elementManager) {
      return;
    }

    scroller().triggerMode = triggerMode();

    if (autoLoadNow()) {
      elementManager.enableTriggers();
    } else {
      elementManager.disableTriggers();
    }
  };

  /** Starts once the list and the marks around it are all in the document. */
  const attach = (): void => {
    if (scroller().dataManager) {
      // Every render comes by here. Enabled again, a mark in view loads again.
      if (scroller().triggerMode !== triggerMode()) {
        setTriggers();
      }

      return;
    }

    // SAFETY: a page is HTML, so its elements are HTML elements.
    const [htmlStart, htmlEnd, htmlItems] = [
      elementOr(startElement, refs().start),
      elementOr(endElement, refs().end),
      elementOr(itemsElement, refs().items),
    ] as (HTMLElement | null)[];

    if (!htmlStart || !htmlEnd || !htmlItems) {
      return;
    }

    const instance = useInfiniteScroll({
      getEndElement: () => htmlEnd,
      getItemsElement: () => htmlItems,
      getPropName: () => data,
      getReloadOptions: () => latest().current.params ?? {},
      getScrollableParent: () => getScrollableParent(htmlItems),
      getStartElement: () => htmlStart,
      getTriggerMargin: () => latest().current.buffer ?? 0,
      inReverseMode: () => latest().current.reverse ?? false,
      onBeforeNextRequest: () => {
        loadingNext.set(true);
        failedNext.set(false);
      },
      onBeforePreviousRequest: () => {
        loadingPrevious.set(true);
        failedPrevious.set(false);
      },
      onCompleteNextRequest: ({ completed, failed }) => {
        loadingNext.set(false);
        failedNext.set(failed);

        if (completed) {
          syncFromManager();
        }
      },
      onCompletePreviousRequest: ({ completed, failed }) => {
        loadingPrevious.set(false);
        failedPrevious.set(failed);

        if (completed) {
          syncFromManager();
        }
      },
      onDataReset: () => {
        failedPrevious.set(false);
        failedNext.set(false);
        syncFromManager();
      },
      shouldFetchNext: () => !latest().current.onlyPrevious,
      shouldFetchPrevious: () => !latest().current.onlyNext,
      shouldPreserveUrl: () => latest().current.preserveUrl ?? false,
    });

    Object.assign(scroller(), instance);
    syncFromManager();
    instance.elementManager.setupObservers();
    instance.elementManager.processServerLoadedElements(
      instance.dataManager.getLastLoadedPage()
    );

    setTriggers();

    if (autoScroll ?? reverse) {
      const parent = getScrollableParent(htmlItems);

      if (parent) {
        parent.scrollTo({ behavior: "instant", top: parent.scrollHeight });
      } else {
        window.scrollTo({
          behavior: "instant",
          top: document.body.scrollHeight,
        });
      }
    }
  };

  watch(requestCount, () => {
    setTriggers();
  });

  watch.once(() => () => {
    scroller().flush?.();
  });

  const flags: InfiniteFlags = {
    failedNext: failedNext(),
    failedPrevious: failedPrevious(),
    hasNextPage: hasNextPage(),
    hasPreviousPage: hasPreviousPage(),
    loadingNext: loadingNext(),
    loadingPrevious: loadingPrevious(),
  };

  const autoLoad = autoLoadNow();
  const headerAuto = autoLoad && !onlyNext;
  const footerAuto = autoLoad && !onlyPrevious;

  const fetchPrevious = (): void => {
    scroller().dataManager?.fetchPrevious();
  };

  const fetchNext = (): void => {
    scroller().dataManager?.fetchNext();
  };

  const startRef = browserRef((element) => {
    refs().start = element;
    attach();
  });

  const endRef = browserRef((element) => {
    refs().end = element;
    attach();
  });

  const onItems = browserRef((element) => {
    refs().items = element;
    attach();
  });

  const parts = renderInfiniteParts({
    as,
    attributes,
    children,
    endRef,
    flags,
    footerAuto,
    headerAuto,
    loading,
    next,
    onItems,
    previous,
    scroller: { fetchNext, fetchPrevious },
    showEnd: endElement === undefined,
    showStart: startElement === undefined,
    startRef,
  });

  return reverse ? parts.toReversed() : parts;
};

/**
 * Paginate a `scrollProps` collection as the user scrolls. The server
 * paginates one page; the client fetches the rest through partial reloads.
 */
export const InfiniteScroll = (
  props: InfiniteScrollProps & NativeDivProps
): View => {
  const { data, endElement, itemsElement, startElement } = props;

  // Core follows one list between fixed elements: another list starts anew.
  return h(ScrollArea, {
    ...props,
    key: [data, startElement, endElement, itemsElement].join("\n"),
  });
};
