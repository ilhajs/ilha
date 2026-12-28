export { http, progress, router } from "@inertiajs/core";

export type {
  Errors,
  ErrorValue,
  FlashData,
  Method,
  Page,
  PageProps,
  Progress,
  SharedPageProps,
  UrlMethodPair,
  VisitOptions,
} from "@inertiajs/core";

export { resetLayoutProps, setLayoutProps } from "./app";

export { createInertiaApp } from "./create-inertia-app";

export type {
  InertiaAppOptions,
  InertiaRenderFunction,
} from "./create-inertia-app";

export {
  Deferred,
  InfiniteScroll,
  usePoll,
  usePrefetch,
  WhenMounted,
  WhenVisible,
} from "./extras";

export type {
  DeferredProps,
  InfiniteScrollProps,
  UsePollResult,
  UsePrefetchResult,
  WhenVisibleProps,
} from "./extras";

export { Form, useForm, useRemember } from "./form";

export type {
  InertiaForm,
  InertiaFormProps,
  InertiaFormSlot,
  SetDataAction,
  SetDefaultsAction,
} from "./form";

export { Head } from "./head";

export type { HeadProps } from "./head";

export { Link, useLink } from "./link";

export type { LinkProps, UseLinkOptions, UseLinkProps } from "./link";

export type {
  InertiaAppLayout,
  InertiaComponent,
  InertiaLayout,
  InertiaPageComponent,
  InertiaPageModule,
  InertiaResolve,
} from "./types";

export { usePage, useProp } from "./use-page";

export type { InertiaProp } from "./use-page";
