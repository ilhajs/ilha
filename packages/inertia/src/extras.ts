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
import { atom, h, watch } from "ilha";
import type { View } from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import { usePage } from "./use-page";
import { hasPath } from "./utils";

const isSlotFn = <P>(
  slot: View | ((props: P) => View)
): slot is (props: P) => View =>
  slot instanceof Object && "call" in slot && !("$$ilha" in slot);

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

  const defined = keys.every((key) => hasPath(page.props, key));
  const rescued = keys.some((key) => page.rescuedProps.includes(key));

  watch.once(() => {
    const onStart = router.on("start", (event) => {
      const { visit } = event.detail;

      if (
        visit.preserveState === true &&
        globalThis.window !== undefined &&
        isSameUrlWithoutQueryOrHash(visit.url, window.location) &&
        partialReloadRequestsSomeProps(visit, keys)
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
  readonly data?: string | readonly string[];
  readonly params?: ReloadOptions;
  readonly buffer?: number;
  readonly as?: string;
  readonly always?: boolean;
  readonly fallback?: View | (() => View);
  readonly children: View | ((props: { fetching: boolean }) => View);
}

const reloadParamsFor = (
  params: ReloadOptions | undefined,
  keys: string[]
): ReloadOptions => ({
  preserveErrors: true,
  ...params,
  only: keys,
});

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
  const keys = keysOf(data);

  const loaded = atom(
    keys.length > 0 && keys.every((key) => hasPath(page.props, key))
  );

  const fetching = atom(false);
  const busy = atom.lazy(() => ({ current: false }), { snapshot: false });

  const observer = atom.lazy<{ current?: IntersectionObserver }>(() => ({}), {
    snapshot: false,
  });

  const load = (): void => {
    if (busy().current || (!always && loaded())) {
      return;
    }

    busy().current = true;
    fetching.set(true);

    const reload = reloadParamsFor(params, keys);

    router.reload({
      ...reload,
      onFinish: (visit) => {
        loaded.set(true);
        busy().current = false;
        fetching.set(false);
        reload.onFinish?.(visit);
      },
      onStart: (visit) => {
        busy().current = true;
        fetching.set(true);
        reload.onStart?.(visit);
      },
    });
  };

  watch.once(() => () => {
    observer().current?.disconnect();
  });

  if (keys.length === 0) {
    return runSlot(children, { fetching: fetching() });
  }

  if (loaded() && !always) {
    return runSlot(children, { fetching: fetching() });
  }

  const ref = (element: Element | null): void => {
    observer().current?.disconnect();
    observer().current = undefined;

    if (element === null) {
      return;
    }

    const next = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          load();
        }
      },
      { rootMargin: `${String(buffer)}px` }
    );

    next.observe(element);
    observer().current = next;
  };

  const fallbackView = runSlot(fallback, { fetching: fetching() });

  if (loaded()) {
    return runSlot(children, { fetching: fetching() });
  }

  // SAFETY: `as` defaults to a div and callers pass tag names only.
  const tag = as as "div";

  return h(tag, { ref }, fallbackView);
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

/** Prefetch state for the current URL. Mirrors the other adapters' `usePrefetch`. */
export const usePrefetch = (options: VisitOptions = {}): UsePrefetchResult => {
  const path = globalThis.window === undefined ? "" : window.location.pathname;

  const cached =
    globalThis.window === undefined ? null : router.getCached(path, options);

  const inFlight =
    globalThis.window === undefined
      ? null
      : router.getPrefetching(path, options);

  const lastUpdatedAt = atom<number | null>(cached?.staleTimestamp ?? null);
  const isPrefetching = atom(inFlight !== null);
  const isPrefetched = atom(cached !== null);

  watch.once(() => {
    const onPrefetching = router.on("prefetching", (event) => {
      if (event.detail.visit.url.pathname === window.location.pathname) {
        isPrefetching.set(true);
      }
    });

    const onPrefetched = router.on("prefetched", (event) => {
      if (event.detail.visit.url.pathname === window.location.pathname) {
        isPrefetching.set(false);
        isPrefetched.set(true);
        lastUpdatedAt.set(event.detail.fetchedAt);
      }
    });

    return () => {
      onPrefetched();
      onPrefetching();
    };
  });

  return {
    flush: () => {
      router.flush(path, options);
    },
    isPrefetched: isPrefetched(),
    isPrefetching: isPrefetching(),
    lastUpdatedAt: lastUpdatedAt(),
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

interface InfiniteScroller {
  dataManager?: ReturnType<typeof useInfiniteScroll>["dataManager"];
  elementManager?: ReturnType<typeof useInfiniteScroll>["elementManager"];
}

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

/**
 * Paginate a `scrollProps` collection as the user scrolls. The server
 * paginates one page; the client fetches the rest through partial reloads.
 */
export const InfiniteScroll = (
  props: InfiniteScrollProps & NativeDivProps
): View => {
  const {
    as = "div",
    autoScroll,
    buffer: _buffer,
    children,
    data,
    endElement,
    itemsElement,
    loading,
    manual = false,
    manualAfter = 0,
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

  /** Starts once the list and the marks around it are all in the document. */
  const attach = (): void => {
    // SAFETY: a page is HTML, so its elements are HTML elements.
    const [htmlStart, htmlEnd, htmlItems] = [
      elementOr(startElement, refs().start),
      elementOr(endElement, refs().end),
      elementOr(itemsElement, refs().items),
    ] as (HTMLElement | null)[];

    if (scroller().dataManager || !htmlStart || !htmlEnd || !htmlItems) {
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

    scroller().dataManager = instance.dataManager;
    scroller().elementManager = instance.elementManager;
    syncFromManager();
    instance.elementManager.setupObservers();
    instance.elementManager.processServerLoadedElements(
      instance.dataManager.getLastLoadedPage()
    );

    if (autoLoadNow()) {
      instance.elementManager.enableTriggers();
    }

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

  const autoLoadNow = (): boolean =>
    !manual && (manualAfter <= 0 || requestCount() < manualAfter);

  watch(requestCount, () => {
    if (autoLoadNow()) {
      scroller().elementManager?.enableTriggers();
    } else {
      scroller().elementManager?.disableTriggers();
    }
  });

  watch.once(() => () => {
    scroller().dataManager?.removeEventListener();
    scroller().dataManager?.flush();
    scroller().elementManager?.flushAll();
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

  const startRef = (element: Element | null): void => {
    refs().start = element;
    attach();
  };

  const endRef = (element: Element | null): void => {
    refs().end = element;
    attach();
  };

  const onItems = (element: Element | null): void => {
    refs().items = element;
    attach();
  };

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
