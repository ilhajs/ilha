import type { LayoutCallbackReturn, Page } from "@inertiajs/core";
import type { View } from "ilha";

/**
 * An ilha page or layout component. `never` lets it name the props it takes;
 * whether the server sends those is beyond what types can check.
 */
export type InertiaComponent = (
  props: never
) =>
  | View
  | Promise<View | undefined>
  | Generator<View, View | undefined, View>
  | undefined;

/** A page layout: a component, a list of components, or props for the app default. */
export type InertiaLayout = LayoutCallbackReturn<InertiaComponent>;

/** Pick the app-wide default layout for a page. */
export type InertiaAppLayout = (name: string, page: Page) => InertiaLayout;

/** A page component, optionally carrying a static `layout`. */
export type InertiaPageComponent = InertiaComponent & {
  layout?: InertiaLayout;
};

export interface InertiaPageModule {
  readonly default: InertiaComponent;
}

/** Resolve a page name to its module. Plain objects and lazy imports both work. */
export type InertiaResolve = (
  name: string,
  page?: Page
) => InertiaPageModule | Promise<InertiaPageModule>;
