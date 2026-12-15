import type { ComponentFn, Fragment, JsxComponent, PropBag } from "./types.ts";
import { createJsxVNode } from "./vnode.ts";

export type { View } from "./types.ts";

export type { JSX } from "./jsx-types.ts";

export { Fragment, h } from "./vnode.ts";

export const jsx = (
  type: string | Fragment | ComponentFn | JsxComponent,
  props: PropBag | null,
  key?: string | number
): ReturnType<typeof createJsxVNode> => createJsxVNode(type, props, key);

export const jsxs = jsx;
export const jsxDEV = jsx;
