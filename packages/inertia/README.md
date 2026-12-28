# @ilha/inertia

[Ilha](https://ilha.build) pages for [Inertia.js](https://inertiajs.com) 3: your server keeps the routes, the data and the checks, and answers with a page's name and props. No API, no client-side routes. It works with every Inertia backend, such as [bxum](https://github.com/ryuzcorp/bxum), Laravel, Rails or Django.

Visits, history, prefetching and merging are `@inertiajs/core`'s; this package draws the pages.

## Set up

```sh
npm install @ilha/inertia ilha effect
npm install -D vite @inertiajs/vite typescript
```

```ts
// vite.config.ts
import inertia from "@ilha/inertia/vite";
import { defineConfig } from "vite";

export default defineConfig(({ isSsrBuild }) => ({
  build: {
    manifest: !isSsrBuild,
    outDir: isSsrBuild ? "dist/ssr" : "dist/client",
    rolldownOptions: { input: "src/main.tsx" },
  },
  plugins: [inertia({ ssr: "src/main.tsx" })],
}));
```

Set `"jsx": "react-jsx"` and `"jsxImportSource": "ilha"` in `tsconfig.json`.

```tsx
// src/main.tsx
import { createInertiaApp } from "@ilha/inertia";

import { Layout } from "./layout";

createInertiaApp({
  layout: () => Layout,
  pages: "./pages",
  title: (title) => `${title} - My app`,
});
```

```tsx
// src/layout.tsx
import { Link } from "@ilha/inertia";
import type { View } from "ilha";

export const Layout = ({ children }: { children?: View }) => (
  <>
    <nav>
      <Link href="/">Home</Link>
    </nav>
    <main>{children}</main>
  </>
);
```

```tsx
// src/pages/Events/Index.tsx, which the server calls "Events/Index"
import { Head, Link } from "@ilha/inertia";

const Index = ({ events }: { events: { id: number; title: string }[] }) => (
  <>
    <Head title="Events" />
    <ul>
      {events.map((event) => (
        <li key={event.id}>
          <Link href={`/events/${event.id}`}>{event.title}</Link>
        </li>
      ))}
    </ul>
  </>
);

export default Index;
```

`vite build` makes the scripts for the browser, `vite build --ssr` a server that renders pages: run `node dist/ssr/main.js` beside your backend. The same `main.tsx` does both. While `vite` runs, it renders them itself.

## What there is

| Export | For |
| --- | --- |
| `createInertiaApp` | starting the app |
| `Link`, `useLink`, `router` | visits, with `method`, `data`, `only`, `prefetch`, `preserveState` and the other options of Inertia |
| `useForm`, `Form` | forms with errors from the server; `useForm` holds the fields, `Form` reads them from its inputs |
| `usePage`, `useProp` | the page object with its shared props and `flash`; one prop and whether it is loading |
| `Head` | title and meta tags, also when rendered on the server |
| `Deferred`, `WhenVisible`, `InfiniteScroll` | props that come later |
| `usePoll`, `usePrefetch`, `useRemember`, `WhenMounted` | as in Inertia's other adapters |
| `setLayoutProps`, `resetLayoutProps` | props for a layout from the page in it |

They work as [Inertia's documentation](https://inertiajs.com) says for React, with these differences:

- State is Ilha's: `atom()` in place of hooks, `onclick` in place of `onClick`.
- `Page.layout` is a component or a list of them, never a function from page to view: both are functions, and Ilha cannot tell them apart. Choose by page with `layout: (name, page) => ..` of `createInertiaApp`.
- `setLayoutProps()` does nothing on the server. What a layout has to show there goes in the page's props or in `Page.layout`.
- Leave `value` off the inputs of a `Form`: Ilha writes it back on every render. For a form that starts filled in, use `useForm()`.
- There is no Precognition and no `useHttp`.

A layout keeps its atoms from page to page. A page keeps its own while you stay on it with `preserveState`, as form submits and partial reloads do.
