import {
  config,
  isUrlMethodPair,
  mergeDataIntoQueryString,
  resolveUrlMethodPairComponent,
  router,
  shouldIntercept,
} from "@inertiajs/core";
import type {
  CacheForOption,
  LinkPrefetchOption,
  Method,
  RequestPayload,
  UrlMethodPair,
  VisitOptions,
} from "@inertiajs/core";
import { atom, context, h, watch } from "ilha";
import type { View } from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import { PageContext } from "./context";

const DEFAULT_HOVER_DELAY = 75;

type PrefetchMode = LinkPrefetchOption | readonly LinkPrefetchOption[];

const prefetchModesOf = (
  prefetch: boolean | PrefetchMode
): LinkPrefetchOption[] => {
  if (prefetch === true) {
    return ["hover"];
  }

  if (prefetch === false) {
    return [];
  }

  return [prefetch].flat();
};

interface BaseLinkOptions {
  href: string | UrlMethodPair;
  method?: Method | Uppercase<Method>;
  data?: RequestPayload;
  replace?: boolean;
  preserveScroll?: VisitOptions["preserveScroll"];
  preserveState?: VisitOptions["preserveState"];
  preserveUrl?: boolean;
  only?: string[];
  except?: string[];
  headers?: Record<string, string>;
  queryStringArrayFormat?: VisitOptions["queryStringArrayFormat"];
  async?: boolean;
  viewTransition?: VisitOptions["viewTransition"];
  prefetch?: boolean | PrefetchMode;
  cacheFor?: CacheForOption | CacheForOption[];
  cacheTags?: string | string[];
  instant?: boolean;
  component?: string | null;
  pageProps?: VisitOptions["pageProps"];
  onNavigate?: (event: { preventDefault: () => void }) => void;
  onclick?: (event: MouseEvent) => void;
  onmouseenter?: (event: MouseEvent) => void;
  onmouseleave?: (event: MouseEvent) => void;
  onmousedown?: (event: MouseEvent) => void;
  onfocus?: (event: FocusEvent) => void;
  ontouchstart?: (event: TouchEvent) => void;
  children?: View;
}

/** Link options plus `<a>` attributes, which pass through to the element. */
export type LinkProps = BaseLinkOptions &
  Omit<JSX.IntrinsicElements["a"], keyof BaseLinkOptions | "onclick">;

interface LinkTimers {
  hover?: ReturnType<typeof setTimeout>;
}

/** The page an instant visit shows before the server answers. */
const instantComponent = (
  href: string | UrlMethodPair,
  instant: boolean | undefined
): string | null =>
  instant && isUrlMethodPair(href) ? resolveUrlMethodPairComponent(href) : null;

/** A page prefetched by the click that opens it is used at once, never kept. */
const defaultCacheFor = (
  modes: LinkPrefetchOption[]
): CacheForOption | CacheForOption[] =>
  modes.length === 1 && modes[0] === "click"
    ? 0
    : config.get("prefetch.cacheFor");

const unlessPrevented =
  <E extends Event>(
    handler: ((event: E) => void) | undefined,
    then: () => void
  ) =>
  (event: E): void => {
    handler?.(event);

    if (!event.defaultPrevented) {
      then();
    }
  };

/**
 * Navigate through the Inertia router. GET links render an `<a>`; other
 * methods render a `<button>` that sends `data`.
 */
export const Link = (props: LinkProps): View => {
  const {
    async: isAsync,
    cacheFor,
    cacheTags = [],
    children,
    component,
    data = {},
    except,
    headers,
    href,
    instant,
    method = "get",
    onNavigate,
    onclick,
    onfocus,
    onmousedown,
    onmouseenter,
    onmouseleave,
    ontouchstart,
    only,
    pageProps,
    prefetch = false,
    preserveScroll,
    preserveState,
    preserveUrl,
    queryStringArrayFormat,
    replace,
    viewTransition,
    ...attributes
  } = props;

  const inPage = context(PageContext)() !== null;
  const rawVerb = isUrlMethodPair(href) ? href.method : method;

  // SAFETY: method names are HTTP verbs; lowercasing normalizes the accepted uppercase form.
  const verb = rawVerb.toLowerCase() as Method;
  const isGet = verb === "get";
  const modes = inPage ? prefetchModesOf(prefetch) : [];

  if (modes.length > 0 && !isGet) {
    throw new Error(
      'Link: prefetch only supports GET links. Remove `prefetch` or use method="get".'
    );
  }

  const [url, body] = mergeDataIntoQueryString(
    verb,
    isUrlMethodPair(href) ? href.url : href,
    data,
    queryStringArrayFormat
  );

  // SAFETY: GET requests send no body; other methods send the merged form data.
  const visitParams = {
    async: isAsync,
    component: component ?? instantComponent(href, instant),
    data: (isGet ? undefined : body) as RequestPayload | undefined,
    except,
    headers,
    method: verb,
    only,
    pageProps,
    preserveScroll,
    preserveState: preserveState ?? !isGet,
    preserveUrl,
    queryStringArrayFormat,
    replace,
    viewTransition,
  };

  const timers = atom.lazy((): LinkTimers => ({}), {
    snapshot: false,
  });

  const runPrefetch = (): void => {
    if (inPage && url !== window.location.pathname + window.location.search) {
      router.prefetch(url, visitParams, {
        cacheFor: cacheFor ?? defaultCacheFor(modes),
        cacheTags,
      });
    }
  };

  watch.once(() => {
    if (globalThis.window === undefined) {
      return;
    }

    if (modes.includes("mount")) {
      runPrefetch();
    }

    return () => {
      clearTimeout(timers().hover);
    };
  });

  const visit = (event: MouseEvent): void => {
    onclick?.(event);

    if (!inPage || !shouldIntercept(event)) {
      return;
    }

    event.preventDefault();
    let cancelled = false;
    onNavigate?.({
      preventDefault: () => {
        cancelled = true;
      },
    });

    if (cancelled) {
      return;
    }

    router.visit(url, visitParams);
  };

  const hover = modes.includes("hover");
  const click = modes.includes("click");

  const handlers = {
    onclick: (event: MouseEvent): void => {
      if (click) {
        runPrefetch();
      }

      visit(event);
    },
    onfocus: hover ? unlessPrevented(onfocus, runPrefetch) : onfocus,
    onmousedown: click
      ? unlessPrevented(onmousedown, runPrefetch)
      : onmousedown,
    onmouseenter: hover
      ? unlessPrevented(onmouseenter, () => {
          clearTimeout(timers().hover);
          timers().hover = setTimeout(runPrefetch, DEFAULT_HOVER_DELAY);
        })
      : onmouseenter,
    onmouseleave: hover
      ? (event: MouseEvent): void => {
          onmouseleave?.(event);
          clearTimeout(timers().hover);
        }
      : onmouseleave,
    ontouchstart:
      hover || click
        ? unlessPrevented(ontouchstart, runPrefetch)
        : ontouchstart,
  };

  if (isGet) {
    return h("a", { ...attributes, href: url, ...handlers }, children);
  }

  // SAFETY: extra props keep their runtime types; only the static anchor/button currentTarget differs.
  const buttonProps = {
    ...attributes,
    type: "button",
    ...handlers,
  } as JSX.IntrinsicElements["button"];

  return h("button", buttonProps, children);
};

export interface UseLinkOptions {
  replace?: boolean;
  preserveScroll?: VisitOptions["preserveScroll"];
  preserveState?: VisitOptions["preserveState"];
  viewTransition?: VisitOptions["viewTransition"];
  onNavigate?: (event: { preventDefault: () => void }) => void;
  onclick?: (event: MouseEvent) => void;
}

export interface UseLinkProps {
  href: string;
  onclick: (event: MouseEvent) => void;
}

/**
 * Bind router navigation to a native `<a>` without rendering a component.
 * Spreads onto a plain anchor so it stays a direct child of its parent.
 */
export const useLink = (): ((
  href: string,
  options?: UseLinkOptions
) => UseLinkProps) => {
  const inPage = context(PageContext)() !== null;

  return (href: string, options: UseLinkOptions = {}): UseLinkProps => {
    const {
      onNavigate,
      onclick,
      preserveScroll,
      preserveState,
      replace,
      viewTransition,
    } = options;

    return {
      href,
      onclick: (event: MouseEvent): void => {
        onclick?.(event);

        if (!inPage || !shouldIntercept(event)) {
          return;
        }

        event.preventDefault();
        let cancelled = false;
        onNavigate?.({
          preventDefault: () => {
            cancelled = true;
          },
        });

        if (cancelled) {
          return;
        }

        router.visit(href, {
          method: "get",
          preserveScroll,
          preserveState,
          replace,
          viewTransition,
        });
      },
    };
  };
};
