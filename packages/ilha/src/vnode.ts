import type { JSX } from "./jsx-types.ts";
import { hasBrand } from "./shared.ts";
import type {
  ComponentFn,
  Fragment,
  JsxComponent,
  PropBag,
  VNode,
  View,
} from "./types.ts";

export { Fragment } from "./types.ts";

type RawChild = View | readonly RawChild[];

const flattenInto = (items: readonly RawChild[], out: View[]): void => {
  for (const item of items) {
    if (Array.isArray(item)) {
      flattenInto(item, out);
    } else {
      // SAFETY: JSX/h children are View material after flattening arrays.
      out.push(item as View);
    }
  }
};

const normalizeChildren = (
  children: RawChild | undefined,
  owned = false
): View[] => {
  if (children === undefined) {
    return [];
  }

  if (!Array.isArray(children)) {
    // SAFETY: single non-array child is a View.
    return [children as View];
  }

  for (const item of children) {
    if (Array.isArray(item)) {
      const out: View[] = [];
      flattenInto(children, out);

      return out;
    }
  }

  // SAFETY: verified above that `children` contains no nested arrays.
  return owned ? (children as View[]) : [...children];
};

/**
 * Fast JSX factory: avoids double-cloning props and `Array.flat(Infinity)`.
 *
 * @internal
 */
export const createJsxVNode = (
  type: string | Fragment | ComponentFn | JsxComponent,
  props: PropBag | null | undefined,
  key?: string | number
): VNode => {
  const { key: ownKey, children, ...own } = props ?? {};

  return {
    $$ilha: 1,
    // SAFETY: JSX children are View material, including nested arrays.
    children: normalizeChildren(children as RawChild | undefined),
    // SAFETY: a JSX key is a string or number when present.
    key: key === undefined ? (ownKey as string | number | undefined) : key,
    props: own,
    type,
  };
};

/**
 * Untyped factory behind `h`; the JSX runtime forwards through `createJsxVNode`.
 *
 * @internal
 */
export const createVNode = (
  type: string | Fragment | ComponentFn | JsxComponent,
  props: PropBag | null | undefined,
  ...rest: View[]
): VNode => {
  // Unlike JSX's fresh props object, callers can reuse and mutate an h()
  // props bag. Snapshot it so diffing still sees the previous values.
  const { key, children, ...own } = props ?? {};

  if (children !== undefined) {
    // SAFETY: `children` is view material, just like the positional children.
    rest.unshift(children as View);
  }

  return {
    $$ilha: 1,
    children: normalizeChildren(rest, true),
    // SAFETY: a JSX key is a string or number when present.
    key: key as string | number | undefined,
    props: own,
    type,
  };
};

/**
 * Build a vnode. Intrinsic tags take exactly the props JSX accepts, so an
 * unknown tag, a misspelt attribute or a wrongly typed handler is a compile
 * error here exactly as in JSX. Custom elements (`my-widget`) stay a plain
 * prop bag, and components keep their own prop types.
 */
export interface HFn {
  <K extends keyof JSX.IntrinsicElements>(
    type: K,
    props: JSX.IntrinsicElements[K] | null | undefined,
    ...rest: View[]
  ): VNode;
  <P>(
    type: (props: P) => ReturnType<JsxComponent>,
    props: P | null | undefined,
    ...rest: View[]
  ): VNode;
  (
    type: `${string}-${string}` | Fragment | ComponentFn | JsxComponent,
    props: PropBag | null | undefined,
    ...rest: View[]
  ): VNode;
}

// SAFETY: createVNode accepts a supertype of every overload's parameters and
// returns VNode; intrinsic and typed-props bags are plain prop bags at runtime.
export const h = createVNode as HFn;

export const isVNode = <T>(x: T): x is T & VNode => hasBrand(x, "$$ilha");
