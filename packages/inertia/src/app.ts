import {
  createLayoutPropsStore,
  isPropsObject,
  normalizeLayouts,
} from "@inertiajs/core";
import type {
  HeadManager,
  LayoutProps,
  NamedLayoutProps,
  Page,
  PageProps,
} from "@inertiajs/core";
import { atom, h, watch } from "ilha";
import type { Component, View } from "ilha";

import { HeadContext, PageContext } from "./context";
import type {
  InertiaAppLayout,
  InertiaComponent,
  InertiaLayout,
  InertiaPageComponent,
  InertiaPageModule,
} from "./types";
import type { WalkRecord } from "./utils";

/** Layout props shared with every layout, plus per-layout props set by name. */
export const store = createLayoutPropsStore();

/**
 * Set shared layout props, or props for the layout registered under `name`.
 *
 * Does nothing on the server: its store would outlive the request, and the
 * browser's first render, which has to match, could not know the props.
 */
export const setLayoutProps = (
  nameOrProps: string | Partial<LayoutProps>,
  props: NamedLayoutProps[string] = {}
): void => {
  if (globalThis.window === undefined) {
    return;
  }

  if (nameOrProps instanceof Object) {
    store.set(nameOrProps);
  } else {
    store.setFor(nameOrProps, props);
  }
};

/** Drop every layout prop `setLayoutProps` stored. A plain visit does this for you. */
export const resetLayoutProps = (): void => {
  store.reset();
};

const isComponent = (value: unknown): value is InertiaComponent =>
  typeof value === "function";

const withPageProps = (component: InertiaComponent) =>
  // SAFETY: the server sends the props that the page it names takes.
  component as (props: PageProps) => ReturnType<InertiaComponent>;

const isAppLayout = (value: unknown): value is InertiaAppLayout =>
  typeof value === "function";

/** Unwrap a resolved page module to its component. */
export const resolvePageComponent = (
  module: InertiaPageModule | InertiaComponent
): InertiaPageComponent =>
  "default" in module ? (module.default ?? module) : module;

/** Everything one render of an Inertia page needs. */
export interface PageTree {
  readonly component: InertiaPageComponent | null;
  /**
   * Identity of the page instance. A new key mounts the page with fresh
   * atoms; layouts stay unkeyed so they keep theirs across visits.
   */
  readonly pageKey: string | null;
  readonly page: Page;
  readonly layout: InertiaAppLayout | InertiaLayout | undefined;
  readonly head: HeadManager;
}

const renderTree = ({ component, layout, page, pageKey }: PageTree): View => {
  if (!component) {
    return null;
  }

  const { component: pageComponent, props } = page;

  let view: View = h(
    withPageProps(component),
    pageKey === null ? props : { ...props, key: pageKey }
  );

  const { layout: layoutValue } = component;

  const defaultLayout = isAppLayout(layout)
    ? layout(pageComponent, page)
    : layout;

  // SAFETY: what is no component, list or map of layouts is a plain prop bag.
  const callbackProps =
    layoutValue !== null &&
    !isComponent(layoutValue) &&
    !Array.isArray(layoutValue) &&
    isPropsObject(layoutValue, isComponent)
      ? (layoutValue as WalkRecord)
      : null;

  const effectiveLayout = callbackProps
    ? defaultLayout
    : (layoutValue ?? defaultLayout);

  const layouts = normalizeLayouts<InertiaComponent>(
    effectiveLayout,
    isComponent
  );

  if (callbackProps) {
    for (const entry of layouts) {
      entry.props = { ...entry.props, ...callbackProps };
    }
  }

  if (layouts.length > 0) {
    const snapshot = store.get();

    for (const entry of layouts.toReversed()) {
      const named = entry.name ? (snapshot.named[entry.name] ?? {}) : {};

      view = h(
        withPageProps(entry.component),
        { ...props, ...entry.props, ...snapshot.shared, ...named },
        view
      );
    }
  }

  return h(PageContext.Provider, { value: page }, view);
};

export interface PageRootOptions {
  /** Return the tree to render. Called on every render of the root. */
  read: () => PageTree;
  /** Receive a function that rerenders the root after the tree changes. */
  connect?: (rerender: () => void) => void;
}

/**
 * Root component for an Inertia page. The server and the client render the
 * same root, so hydration snapshots line up slot for slot.
 */
export const createPageRoot =
  ({ connect, read }: PageRootOptions): Component =>
  () => {
    const version = atom(0);

    const bump = (): void => {
      version.update((current) => current + 1);
    };

    connect?.(bump);
    version();

    watch.once(() => {
      if (typeof window === "undefined") {
        return;
      }

      return store.subscribe(bump);
    });

    const tree = read();

    return h(HeadContext.Provider, { value: tree.head }, renderTree(tree));
  };
