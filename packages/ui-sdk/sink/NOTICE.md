# Third-party notices for the sink demo

`sink/` is a port of the `ui-sdk.dev/sink` page from [vercel-labs/ui](https://github.com/vercel-labs/ui) (Apache License 2.0) from React to Ilha over `@ilha/ui-sdk`. Component behavior comes from `../src/`; only the demo code was translated, and every tile keeps its upstream id, copy, class names, and styling. The full Apache License 2.0 text is in [./LICENSE](./LICENSE).

- Tile demos, bento chrome, and `uses.generated.ts`: Apache-2.0, (c) Vercel, Inc. (ported with `Ported from … (Apache-2.0)` headers).
- `icons.tsx`: artwork from [@phosphor-icons/react](https://github.com/phosphor-icons/react) (MIT License, (c) phosphor-icons).
- `fonts/`: Geist variable fonts from the [`geist`](https://github.com/vercel/geist-font) npm package (SIL Open Font License 1.1), copied by `build.ts`.
