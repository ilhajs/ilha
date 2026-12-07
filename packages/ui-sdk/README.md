# @ilha/ui-sdk

[Ilha](https://github.com/ilhajs/ilha) bindings for [vercel-labs/ui](https://github.com/vercel-labs/ui) headless behaviors: the `@ui-sdk/solid` package (`v0.1.0-beta.24`) ported to Ilha atoms over the framework-free `@ui-sdk/core` (`v0.1.0-beta.24`).

- **Headless and unstyled** — zero CSS shipped, no tailwind/cva/clsx. State drives `class` / `style` / `children` functions; `data-*` / `aria-*` come from `@ui-sdk/core`, so a11y and keyboard behavior match the Solid package.
- **Same public shape** — `usePrimitive`, `usePart`, `createParts`, `PartProps`, `PrimitiveHandle`, per-component controllers, and `*Options` / `*State` / `*Api` types are all re-exported from `@ui-sdk/core` across 80+ tree-shakeable subpath exports.
- **Ilha reactivity** — one `tick` atom per component instead of Solid signals: core store changes bump it on a microtask and the body re-runs and morphs. See `src/primitive.ts` for the deliberate divergences (no per-part delivery tracking, eager class/style resolution, lowercase `onclick` handlers).

## Install

```sh
bun add @ilha/ui-sdk @ui-sdk/core@0.1.0-beta.24 ilha effect
```

Import from the root barrel or any component subpath:

```tsx
import { Switch } from "@ilha/ui-sdk/switch";
```

## Styling with StyleX

`@ilha/ui-sdk` works out of the box with [StyleX](https://stylexjs.com/docs/learn/): both `stylex.props(...)` (`className` + `style`) and `stylex.attrs(...)` (`class` + `style`) spread cleanly onto any component part, merge with `class` props, and preserve dynamic camelCase CSS custom properties (`--x-*`) alongside `@ui-sdk/core`'s imperative popover and positioning styles.

Core ships its cascade layer and server rules separately: import `@ui-sdk/core/layer.css` once in your app. Under [coatx](https://coatx.ilha.build) import only that file, not `@ui-sdk/core/web.css`, so coatx's own layer order wins.

```tsx
import { Switch, SwitchThumb } from "@ilha/ui-sdk/switch";
import * as stylex from "@stylexjs/stylex";

const styles = stylex.create({
  root: { width: 42, height: 26, borderRadius: 999, padding: 3 },
  checked: { backgroundColor: "oklch(0.68 0.17 150)" },
  thumb: {
    width: 20,
    height: 20,
    borderRadius: "50%",
    backgroundColor: "white",
  },
  thumbChecked: { transform: "translateX(16px)" },
});

export function ToggleSwitch() {
  return (
    <Switch
      class={(state) =>
        stylex.attrs(styles.root, state.checked && styles.checked).class
      }
    >
      <SwitchThumb
        class={(state) =>
          stylex.attrs(styles.thumb, state.checked && styles.thumbChecked).class
        }
      />
    </Switch>
  );
}
```

## Overlay & portal notes

Ilha has no portal primitive, so popups, dialogs, menus, popovers, selects, and sheets render inline in place while their slot is present (`container` is accepted and ignored, and the sheet viewport wrapper is skipped). Token custom rendering (`renderToken`) mounts one island per host instead of a portal.

## Sink demo

The interactive sink demo (`ui-sdk.dev/sink` ported to Ilha over `@ilha/ui-sdk`) lives in [ilhajs/coatx](https://github.com/ilhajs/coatx/tree/main/website/src/sink) — [live demo](https://ilhajs.github.io/coatx/sink).

## Development

- `bun run typecheck` — `tsc --noEmit`
- `bun run test` — unit tests
- `bun run build` — library build (`dist/`, via tsdown)

## License

[MIT](./LICENSE).
