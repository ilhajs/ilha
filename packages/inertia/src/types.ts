import type { LayoutCallbackReturn, Page, PageProps } from "@inertiajs/core";
import type { View } from "ilha";

/** An ilha page component: the default export of a page module. */
export type InertiaComponent = (
  props: PageProps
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
