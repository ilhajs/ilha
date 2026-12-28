import type { Page, PageProps } from "@inertiajs/core";
import { propRefreshes } from "@inertiajs/core";
import { atom, context, watch } from "ilha";

import { PageContext } from "./context";

const readPage = (hook: string): Page => {
  const page = context(PageContext)();

  if (!page) {
    throw new Error(`${hook} must be used inside an Inertia page.`);
  }

  return page;
};

/** The current Inertia page. Rerenders the component when the page changes. */
export const usePage = <Props extends PageProps = PageProps>(): Page<Props> =>
  // SAFETY: callers name the prop shape their backend sends.
  readPage("usePage()") as Page<Props>;

/** One page prop with its deferred-loading state. */
export interface InertiaProp<T> {
  readonly value: T | undefined;
  readonly loading: boolean;
  readonly loaded: boolean;
}

/** Read one page prop; `loading` is true while a deferred reload fills it. */
export const useProp = <T = unknown>(name: string): InertiaProp<T> => {
  const page = usePage();
  const tick = atom(0);

  watch.once(() => {
    if (globalThis.window === undefined) {
      return;
    }

    const off = propRefreshes.onChange(() => {
      try {
        tick.update((n) => n + 1);
      } catch (error) {
        // The component unmounted without cleanup (e.g. torn-down tests):
        // drop the stale listener like a no-op setState would.
        // SAFETY: only the error code is read; anything else rethrows.
        const { code } = error as { code?: string };

        if (code === "ILHA003") {
          off();
        } else {
          throw error;
        }
      }
    });

    return off;
  });

  tick();

  // SAFETY: callers name the prop type their backend sends.
  const value = page.props[name] as T | undefined;

  return {
    loaded: value !== undefined,
    loading: propRefreshes.isRefreshing(name),
    value,
  };
};
