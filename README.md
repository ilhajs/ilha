<div align="center">

# Ilha

### The tiny, isomorphic UI library for interactive islands

Build reactive components once. Render them on the server, mount them in the browser, and ship JavaScript only where it earns its place.

[![Continuous Integration](https://github.com/ilhajs/ilha/actions/workflows/ci.yml/badge.svg)](https://github.com/ilhajs/ilha/actions/workflows/ci.yml) [![NPM Version](https://img.shields.io/npm/v/ilha)](https://www.npmjs.com/package/ilha) ![Minified + gzip size](https://badgen.net/bundlephobia/minzip/ilha) [![Discord](https://img.shields.io/discord/1428724223756472373)](https://discord.gg/WnVTMCTz74)

[Website](https://ilha.build) · [Documentation](https://ilha.build/guide/getting-started/introduction) · [Quick start](#quick-start) · [Templates](#start-from-a-template) · [LLM docs](https://ilha.build/llms.txt) · [Discord](https://discord.gg/WnVTMCTz74)

</div>

> **Beta:** Ilha is ready to try, but its API may still evolve before 1.0.

## Why Ilha?

Most UI frameworks hydrate an application. Ilha hydrates **only the components that need to be interactive**.

- **Tiny by architecture** — static HTML stays static. Your users download code for active regions, not an entire page.
- **No virtual DOM** — atoms drive local updates and Ilha morphs the existing DOM in place.
- **No compiler required** — standard JSX/TSX, or `h()` when you cannot use JSX.
- **One component, every environment** — the same function renders on the server, mounts in the browser, and hydrates in place.
- **A consistent SSR story** — `renderToString()` waits until idle, then serializes HTML and an optional atom snapshot.
- **Progressive by default** — add one component to server-rendered HTML or compose a complete SPA. You choose the boundary.
- **Small API, strong TypeScript** — function components, `atom()`, `watch()`, `when`, and JSX. `h()` is type-checked exactly like JSX.
- **Backend and runtime agnostic** — web platform primitives and ESM, so it fits existing servers, edge runtimes, static sites, and browsers.

Because Ilha sends only the interactive parts of a page, real applications can ship **around 5× less client JavaScript than whole-page hydration**. The exact result depends on your component boundaries and dependencies—measure your production bundle, not the slogan.

## Ilha vs. full-app frameworks

|  | Ilha | Typical full-app hydration |
| --- | --- | --- |
| Client boundary | Each interactive component | The application root |
| Update model | Atoms + direct DOM morphing | Virtual DOM reconciliation |
| Server and client component | The same function | Often separate execution constraints |
| SSR API | `renderToString()` | Framework-specific renderer |
| Hydration | Explicit, local, snapshot-aware | Usually application-wide |
| Compiler | Optional | Often required for best results |
| Adoption | One component or a complete app | Usually controls the application |

Ilha is not trying to be a batteries-included platform. It is the small rendering and reactivity layer you can bring to the stack you already have.

## Quick start

```sh
npm install ilha effect
```

`effect` is a peer dependency.

Configure JSX once:

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "ilha"
  }
}
```

Write a component:

```tsx
import { atom } from "ilha";

export const Counter = ({ start = 0 }: { start?: number }) => {
  const count = atom(start);

  return (
    <button
      type="button"
      onclick={() => count.update((value: number) => value + 1)}
    >
      Count: {count}
    </button>
  );
};
```

### Mount it in the browser

```ts
import { mount } from "ilha";

import { Counter } from "./counter";

mount(document.getElementById("app")!, () => Counter({ start: 0 }));
```

### Render it on the server

```ts
import { renderToString } from "ilha";

import { Counter } from "./counter";

const html = await renderToString(() => Counter({ start: 10 }));
```

### Render now, hydrate later

```ts
import { mount, renderToString } from "ilha";

import { Counter } from "./counter";

const html = await renderToString(() => Counter({ start: 10 }));

const host = document.querySelector("[data-ilha]");
if (host) mount(host, () => Counter({ start: 10 }), { hydrate: true });
```

No duplicate template. No separate client component. No hydration flicker.

## A small reactive toolbox

```tsx
import {
  atom,
  batch,
  untrack,
  watch,
  when,
  mount,
  renderToString,
  h,
  createContext,
  context,
  ErrorBoundary,
  unsafe,
} from "ilha";
```

| Export | Use it for |
| --- | --- |
| `atom()` | Component-local reactive slots |
| `batch()` / `untrack()` | Coalesce atom writes / read without subscribing |
| `watch()` | Side effects on atom or stream changes |
| `when()` | Per-emission generator body (interrupts stale work) |
| `mount()` | Activate or hydrate a component in the DOM |
| `renderToString()` | Serialize a component to HTML |
| `h` / `Fragment` | JSX factory, type-checked like JSX |
| `createContext()` / `context()` | Values shared down the tree |
| `ErrorBoundary` | Contain failures in a subtree |
| `unsafe()` | Raw, trusted HTML |

Ordinary event handlers stay ordinary functions (`onclick={handler}`). Lists are Streams of data, not atoms of JSX.

## Built for the web you already have

### Add components to any server-rendered page

Emit a `data-ilha` host, load your client module, and call `mount()`. Ilha does not require control over your backend or document.

### Build a server-rendered app with Void

[`@ilha/void`](https://ilha.build/guide/void) renders [Void](https://void.cloud) pages, layouts, forms, and islands with Ilha. Void handles file routing, loaders, actions, and deployment.

[`@ilha/inertia`](https://ilha.build/guide/inertia) renders the pages of an [Inertia.js](https://inertiajs.com) backend, such as [bxum](https://github.com/ryuzcorp/bxum) or Laravel. The server keeps the routes and the data, and sends props instead of an API.

### Use Ilha inside Astro

[`@ilha/astro`](https://ilha.build/guide/astro) turns Ilha components into first-class Astro islands with `client:load`, `client:idle`, `client:visible`, `client:media`, and `client:only`.

### Model bigger islands as Elm-style components

[`@ilha/model`](https://ilha.build/guide/ui/model) gives one island a Schema-typed model and messages, an exhaustive `update`, named Commands, Subscriptions, and per-component services, all built on Effect. `@ilha/model/test` runs `update` without a DOM.

### Build accessible headless widgets

[`@ilha/ui-sdk`](https://ilha.build/guide/ui/ui-sdk) wraps `@ui-sdk/core` headless behaviors (`Switch`, `Dialog`, `Tabs`, `SegmentedControl`, `Select`, `Command`, and 80+ subpath exports) in unstyled Ilha components with StyleX support.

### Inspect live islands

[`@ilha/devtools`](https://ilha.build/guide/devtools) shows the component tree, atoms, and model message logs in the browser, in a panel, or to a coding agent through WebMCP tools.

## Start from a template

Scaffold a starter with [VICE](https://ryuzcorp.com/vice/):

| Template | Stack | Create |
| --- | --- | --- |
| App | Void + Ilha + Effect | `npm create vice my-app -- --template app` |
| Website | Astro + `@ilha/astro` | `npm create vice my-site -- --template website` |

With Bun, use `bun create vice my-app --template app` (or `--template website`). Configure either starter in the browser with the [VICE builder](https://ryuzcorp.com/vice/new/). To add Ilha to an existing project instead, follow [Quick start](#quick-start).

## Packages

| Package | Version | What it does |
| --- | --- | --- |
| [`ilha`](./packages/ilha) | [![npm](https://img.shields.io/npm/v/ilha)](https://www.npmjs.com/package/ilha) | Components, atoms, JSX runtime, SSR, hydration, and DOM morphing |
| [`@ilha/model`](./packages/model) | [![npm](https://img.shields.io/npm/v/@ilha/model)](https://www.npmjs.com/package/@ilha/model) | Elm-style components: Schema model and messages, Commands, Subscriptions, `Story` tests |
| [`@ilha/ui-sdk`](./packages/ui-sdk) | [![npm](https://img.shields.io/npm/v/@ilha/ui-sdk)](https://www.npmjs.com/package/@ilha/ui-sdk) | Headless, accessible UI components over `@ui-sdk/core` with StyleX support |
| [`@ilha/void`](./packages/void) | [![npm](https://img.shields.io/npm/v/@ilha/void)](https://www.npmjs.com/package/@ilha/void) | Void integration: pages, layouts, forms, navigation, and islands |
| [`@ilha/inertia`](./packages/inertia) | [![npm](https://img.shields.io/npm/v/@ilha/inertia)](https://www.npmjs.com/package/@ilha/inertia) | Inertia.js integration: Ilha pages on any Inertia backend |
| [`@ilha/astro`](./packages/astro) | [![npm](https://img.shields.io/npm/v/@ilha/astro)](https://www.npmjs.com/package/@ilha/astro) | Astro renderer (`renderToString` + `mount`) |
| [`@ilha/devtools`](./packages/devtools) | [![npm](https://img.shields.io/npm/v/@ilha/devtools)](https://www.npmjs.com/package/@ilha/devtools) | Inspect live islands from the browser, a panel, or a coding agent |

`ilha` also ships subpath entries:

| Entry | What it does |
| --- | --- |
| [`ilha/test`](https://ilha.build/guide/recipes/testing) | Render harness that settles on idle |
| [`ilha/debug`](https://ilha.build/guide/devtools) | `inspect()` and `onChange()` over live roots |
| [`ilha/oxlint`](https://ilha.build/guide/recipes/oxlint) | Lint rules for Ilha's primitives |
| `ilha/renderer` | Paint to custom hosts with your own `PaintOps` |

## Documentation for humans and agents

- Read the [documentation](https://ilha.build/guide/getting-started/introduction).
- Give an AI coding tool the compact [`llms.txt`](https://ilha.build/llms.txt).
- Use [`llms-full.txt`](https://ilha.build/llms-full.txt) when it needs the complete documentation in one file.

## Community

Have a question or built something with Ilha? [Join Discord](https://discord.gg/WnVTMCTz74), [follow Ilha on X](https://x.com/ilha_js), or open an issue.

## Contributors

<a href="https://github.com/ilhajs/ilha/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=ilhajs/ilha" alt="Ilha contributors" />
</a>

## License

[MIT](./LICENSE)
