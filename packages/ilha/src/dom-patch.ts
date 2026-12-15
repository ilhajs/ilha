import { isAtomHandle } from "./atom.ts";
import { bindEvents, eventTypeFromProp } from "./events.ts";
import {
  morphInner,
  place,
  restoreFocus,
  snapshotFocus,
  stableSet,
} from "./morph.ts";
import type { FormControlKey, PaintContext } from "./paint-core.ts";
import type { FiberLocal } from "./runtime.ts";
import {
  isSafeUrlAttrValue,
  isUrlAttributeName,
  serializeStyleAttr,
} from "./security.ts";
import {
  isBigInt,
  isFunction,
  isIterable,
  isNumber,
  isObject,
  isString,
  KEY_ATTR,
  skip,
} from "./shared.ts";
import { Fragment } from "./types.ts";
import type {
  AtomHandle,
  PropBag,
  PropValue,
  StyleObject,
  VNode,
  View,
} from "./types.ts";
import { isUnsafeHtml } from "./unsafe.ts";
import { isVNode } from "./vnode.ts";

const SVG_NS = "http://www.w3.org/2000/svg";
const MATHML_NS = "http://www.w3.org/1998/Math/MathML";
const PRESERVE_ATTR = "data-morph-preserve";

const KIND_EL = 1;
const KIND_TEXT = 2;
const KIND_HOLE = 3;
const KIND_RAW = 4;

interface MountedEl {
  readonly kind: typeof KIND_EL;
  dom: Element;
  vnode: VNode;
  readonly tag: string;
  readonly key: string | number | undefined;
  children: MountedNode[] | undefined;
  morphChildren?: boolean;
  text: string | undefined;
  hasDynamic: boolean;
}

interface MountedText {
  readonly kind: typeof KIND_TEXT;
  dom: Text;
  text: string;
  readonly key: undefined;
  readonly hasDynamic: false;
}

// Match atom hosts independently of ordinary unkeyed siblings. Their identity
// is the underlying atom, not the position where a handle appears.
type PatchKey = string | number | AtomHandle<unknown>["atom"];

interface MountedHole {
  readonly kind: typeof KIND_HOLE;
  dom: Element | Text;
  readonly key: PatchKey | undefined;
  readonly hasDynamic: true;
}

interface MountedRaw {
  readonly kind: typeof KIND_RAW;
  dom: Node;
  nodes: Node[];
  html: string;
  readonly key: undefined;
  readonly hasDynamic: false;
}

type MountedNode = MountedEl | MountedText | MountedHole | MountedRaw;

const EMPTY_MOUNTED: MountedNode[] = [];

type FormNode = HTMLElement & {
  value?: string;
  defaultValue?: string;
  checked?: boolean;
  selected?: boolean;
};

type PaintCtx = PaintContext<Node>;

const isPrimitiveText = (v: View): v is string | number | bigint =>
  isString(v) || isNumber(v) || isBigInt(v);

const hasKey = (view: VNode): boolean =>
  view.key !== null && view.key !== undefined;

const viewKey = (view: View): PatchKey | undefined => {
  if (isVNode(view)) {
    return view.key ?? undefined;
  }

  return isAtomHandle(view) ? view.atom : undefined;
};

const sameKey = (prev: MountedNode, next: View): boolean =>
  prev.key === viewKey(next);

const startsWithOn = (k: string): boolean =>
  (k[0] === "o" || k[0] === "O") && (k[1] === "n" || k[1] === "N");

const isCamelOn = (k: string): boolean => {
  const c = k.codePointAt(2) ?? 0;

  return c >= 65 && c <= 90;
};

const isEventKey = (key: string): boolean =>
  startsWithOn(key) && (key.length >= 5 || isCamelOn(key));

const isSrcdoc = (k: string): boolean =>
  k.length === 6 && (k === "srcdoc" || k.toLowerCase() === "srcdoc");

const isFormControlKey = (k: string): k is FormControlKey =>
  k === "value" || k === "checked" || k === "selected";

const childNsFor = (
  tag: string,
  parentNs: string | undefined
): string | undefined => {
  if (tag === "svg" || tag === "SVG") {
    return SVG_NS;
  }

  if (tag === "math" || tag === "MATH") {
    return MATHML_NS;
  }

  if (
    parentNs !== undefined &&
    (tag === "foreignObject" ||
      tag === "foreignobject" ||
      tag.toLowerCase() === "foreignobject")
  ) {
    return undefined;
  }

  return parentNs;
};

const isPreserved = (preserve: string | null, token: string): boolean => {
  if (preserve === null) {
    return false;
  }

  if (preserve === token) {
    return true;
  }

  return preserve.split(/\s+/u).includes(token);
};

const toggleAttr = (el: Element, name: string, on: boolean): void => {
  if (on) {
    el.setAttribute(name, "");
  } else {
    el.removeAttribute(name);
  }
};

const setDomFormControl = (
  el: Element,
  key: FormControlKey,
  v: PropValue
): void => {
  // SAFETY: form controls expose value/checked/selected live properties.
  const node = el as FormNode;
  const set = v !== null && v !== undefined;

  if (key !== "value") {
    if (!set) {
      el.removeAttribute(key);

      return;
    }

    const bool = Boolean(v);

    if (node[key] !== bool) {
      node[key] = bool;
    }

    toggleAttr(el, key, bool);

    return;
  }

  if (!set) {
    if (el.localName !== "textarea" && el.localName !== "select") {
      el.removeAttribute("value");
    }

    return;
  }

  const text = String(v);

  if (el.localName === "textarea") {
    if (node.defaultValue !== text) {
      node.defaultValue = text;
    }
  } else if (el.localName !== "select" && el.getAttribute("value") !== text) {
    el.setAttribute("value", text);
  }

  if (el.localName === "select" || node.value !== text) {
    node.value = text;
  }
};

const writeAttr = (el: Element, k: string, v: PropValue): void => {
  if (v === false || v === null || v === undefined) {
    el.removeAttribute(k);

    return;
  }

  const str = v === true ? "" : String(v);

  if (isUrlAttributeName(k) && !isSafeUrlAttrValue(el.tagName, k, str)) {
    el.removeAttribute(k);

    return;
  }

  el.setAttribute(k, str);
};

const writeClass = (
  el: Element,
  v: PropValue | undefined,
  ns: string | undefined,
  isMount: boolean
): void => {
  if (v === false || v === null || v === undefined) {
    if (!isMount) {
      el.removeAttribute("class");
    }

    return;
  }

  const str = v === true ? "" : String(v);

  if (ns === undefined) {
    el.className = str;
  } else {
    el.setAttribute("class", str);
  }
};

const attachRefProp = (
  el: Element,
  v: PropValue | undefined,
  fiber: FiberLocal,
  ctx: PaintCtx
): boolean => {
  if (!isFunction(v)) {
    return false;
  }

  // SAFETY: ref callbacks accept the live host element (or null on dispose).
  const refFn = v as (node: Element | null) => void;
  // The painter runs refs after the outermost paint commits and closes the
  // kept holes it did not reach.
  ctx.queueRef(() => refFn(el));
  fiber.holes.push({ dispose: () => refFn(null) });

  return true;
};

const applyFormProp = (
  el: Element,
  k: FormControlKey,
  v: PropValue | undefined,
  fiber: FiberLocal,
  isMount: boolean
): boolean => {
  if (isAtomHandle(v)) {
    const unsub = fiber.registry.subscribe(
      v.atom,
      // SAFETY: a form-control prop handle holds a PropValue.
      (x) => setDomFormControl(el, k, x as PropValue),
      { immediate: true }
    );

    fiber.holes.push({ dispose: unsub });

    return true;
  }

  if (!isMount || v !== undefined) {
    setDomFormControl(el, k, v);
  }

  // Even an identical vnode must restore a controlled field after user edits.
  return v !== null && v !== undefined;
};

const writeStyle = (
  el: Element,
  v: PropValue | undefined,
  isMount: boolean
): void => {
  // SAFETY: style props are string CSS or StyleObject bags.
  const css =
    isString(v) || isObject(v)
      ? serializeStyleAttr(v as string | StyleObject)
      : "";

  if (!isMount || css) {
    // SAFETY: style props apply to HTML/SVG elements, which carry `style`.
    (el as HTMLElement).style.cssText = css;
  }
};

const applySingleMountProp = (
  el: Element,
  k: string,
  v: PropValue | undefined,
  fiber: FiberLocal,
  ns: string | undefined,
  deferValue: boolean,
  ctx: PaintCtx
): boolean => {
  if (k === "class" || k === "className") {
    writeClass(el, v, ns, true);

    return false;
  }

  if (k === "ref") {
    return attachRefProp(el, v, fiber, ctx);
  }

  if (k === "style") {
    writeStyle(el, v, true);

    return false;
  }

  if (k === "htmlFor") {
    el.setAttribute("for", String(v ?? ""));

    return false;
  }

  if (isFormControlKey(k)) {
    return deferValue && k === "value"
      ? false
      : applyFormProp(el, k, v, fiber, true);
  }

  if (!isSrcdoc(k) && !isFunction(v)) {
    writeAttr(el, k, v);
  }

  return false;
};

const applyMountProps = (
  el: Element,
  props: PropBag,
  fiber: FiberLocal,
  ns: string | undefined,
  deferValue: boolean,
  ctx: PaintCtx
): boolean => {
  let hasDynamic = false;
  let hasEvents = false;

  for (const k in props) {
    if (k === "children" || k === "key" || !Object.hasOwn(props, k)) {
      continue;
    }

    if (isEventKey(k)) {
      hasEvents = true;
    } else if (
      applySingleMountProp(el, k, props[k], fiber, ns, deferValue, ctx)
    ) {
      hasDynamic = true;
    }
  }

  if (hasEvents) {
    bindEvents(el, props, fiber);
  }

  return hasDynamic;
};

const hasExplicitValue = (view: VNode): boolean =>
  view.props.value !== undefined && view.props.value !== null;

const applyDeferredFormValue = (
  el: Element,
  props: PropBag,
  fiber: FiberLocal
): boolean => {
  const v = props.value;

  return v === undefined ? false : applyFormProp(el, "value", v, fiber, false);
};

const patchChangedProp = (
  el: Element,
  k: string,
  nextVal: PropValue | undefined,
  ns: string | undefined,
  preserve: string | null
): void => {
  if (k === "class" || k === "className") {
    if (!isPreserved(preserve, "class")) {
      writeClass(el, nextVal, ns, false);
    }

    return;
  }

  if (k === "style") {
    if (!isPreserved(preserve, "style")) {
      writeStyle(el, nextVal, false);
    }

    return;
  }

  if (k === "htmlFor") {
    if (!isPreserved(preserve, "for")) {
      el.setAttribute("for", String(nextVal ?? ""));
    }

    return;
  }

  if (isSrcdoc(k) || isFunction(nextVal)) {
    return;
  }

  if (k !== PRESERVE_ATTR && !isPreserved(preserve, k)) {
    writeAttr(el, k, nextVal);
  } else if (k === PRESERVE_ATTR && !el.hasAttribute(PRESERVE_ATTR)) {
    writeAttr(el, k, nextVal);
  }
};

const removeDroppedProp = (
  el: Element,
  k: string,
  nextProps: PropBag,
  preserve: string | null
): void => {
  if (isFormControlKey(k)) {
    el.removeAttribute(k);

    return;
  }

  if (k === "class" || k === "className") {
    if (
      !isPreserved(preserve, "class") &&
      !Object.hasOwn(nextProps, "class") &&
      !Object.hasOwn(nextProps, "className")
    ) {
      el.removeAttribute("class");
    }

    return;
  }

  if (k === "htmlFor") {
    if (!isPreserved(preserve, "for") && !Object.hasOwn(nextProps, "for")) {
      el.removeAttribute("for");
    }

    return;
  }

  if (k === "style") {
    if (!isPreserved(preserve, "style")) {
      // SAFETY: style props apply to HTML/SVG elements, which carry `style`.
      (el as HTMLElement).style.cssText = "";
    }

    return;
  }

  if (
    k === "open" ||
    k === PRESERVE_ATTR ||
    isPreserved(preserve, k) ||
    isSrcdoc(k)
  ) {
    return;
  }

  el.removeAttribute(k);
};

const shouldDrop = (
  key: string,
  prev: PropBag,
  next: PropBag,
  ns?: string
): boolean => {
  if (
    key === "children" ||
    key === "key" ||
    key === "ref" ||
    !Object.hasOwn(prev, key) ||
    Object.hasOwn(next, key)
  ) {
    return false;
  }

  // HTML folds attribute case; aliases may have just set the same DOM name.
  if (!ns) {
    if (key === "for" && Object.hasOwn(next, "htmlFor")) {
      return false;
    }

    const lower = key.toLowerCase();

    for (const name in next) {
      if (Object.hasOwn(next, name) && name.toLowerCase() === lower) {
        return false;
      }
    }
  }

  return true;
};

// Fresh renders still own declared attributes, even when the value in
// the previous VNode matches. A user or native control may have changed it.
const matchesLiveProp = (
  el: Element,
  key: string,
  value: PropValue | undefined
): boolean => {
  if (isFunction(value)) {
    return true;
  }

  if (key === "htmlFor") {
    return el.getAttribute("for") === String(value ?? "");
  }

  const name = key === "className" ? "class" : key;

  if (value === null || value === undefined || value === false) {
    return !el.hasAttribute(name);
  }

  return el.getAttribute(name) === (value === true ? "" : String(value));
};

const patchProps = (
  el: Element,
  prevProps: PropBag,
  nextProps: PropBag,
  fiber: FiberLocal,
  ns: string | undefined,
  deferValue: boolean,
  preserve: string | null,
  ctx: PaintCtx
): boolean => {
  let hasDynamic = false;
  let hasEvents = false;

  for (const k in nextProps) {
    if (k === "children" || k === "key" || !Object.hasOwn(nextProps, k)) {
      continue;
    }

    const nextVal = nextProps[k];

    if (k === "ref") {
      if (attachRefProp(el, nextVal, fiber, ctx)) {
        hasDynamic = true;
      }

      continue;
    }

    if (isFormControlKey(k)) {
      if (
        !(deferValue && k === "value") &&
        applyFormProp(el, k, nextVal, fiber, false)
      ) {
        hasDynamic = true;
      }

      continue;
    }

    if (isEventKey(k)) {
      hasEvents = true;
    } else if (
      !Object.is(prevProps[k], nextVal) ||
      (k === "style" && isObject(nextVal)) ||
      !matchesLiveProp(el, k, nextVal)
    ) {
      patchChangedProp(el, k, nextVal, ns, preserve);
    }
  }

  for (const k in prevProps) {
    if (isEventKey(k)) {
      hasEvents = true;
    } else if (shouldDrop(k, prevProps, nextProps, ns)) {
      removeDroppedProp(el, k, nextProps, preserve);
    }
  }

  if (hasEvents) {
    bindEvents(el, nextProps, fiber);
  }

  return hasDynamic;
};

// Component, atom, function and stream hosts share their lifetime and slot
// bookkeeping with the SSR and hydration painters.
const hostSlots = new WeakMap<Element, MountedHole>();

/** Leave a removable anchor when a direct slot gives its host to another
 * position, including a subtree reconciled by the live DOM morph. */
export const releaseHostSlot = (dom: Element): void => {
  const former = hostSlots.get(dom);

  if (former) {
    hostSlots.delete(dom);

    if (dom.parentNode) {
      former.dom = document.createTextNode("");
      dom.before(former.dom);
    }
  }
};

const materializeHole = (
  view: View,
  fiber: FiberLocal,
  ctx: PaintCtx,
  prev?: MountedHole
): MountedHole => {
  // SAFETY: each dynamic view materializes a single element host.
  const dom = ctx.materialize(view, fiber)[0] as Element;

  if (prev?.dom === dom) {
    return prev;
  }

  releaseHostSlot(dom);

  const slot: MountedHole = {
    dom,
    hasDynamic: true,
    key: viewKey(view),
    kind: KIND_HOLE,
  };

  hostSlots.set(dom, slot);

  return slot;
};

const createRawNodes = (html: string, parent: Element): Node[] => {
  const range = document.createRange();
  range.selectNodeContents(parent);

  const nodes = [...range.createContextualFragment(html).childNodes];

  // Empty fragments still need a position when replaced before a sibling.
  return nodes.length === 0 ? [document.createTextNode("")] : nodes;
};

const needsFlatten = (v: View): boolean => {
  if (isVNode(v)) {
    return v.type === Fragment;
  }

  if (Array.isArray(v)) {
    return true;
  }

  return isObject(v) && !isUnsafeHtml(v) && !isAtomHandle(v) && isIterable(v);
};

const pushFlat = (v: View, out: View[]): void => {
  if (isVNode(v)) {
    if (v.type === Fragment) {
      for (const child of v.children) {
        pushFlat(child, out);
      }

      return;
    }

    out.push(v);

    return;
  }

  if (Array.isArray(v)) {
    for (const item of v) {
      pushFlat(item, out);
    }

    return;
  }

  if (isObject(v) && !isUnsafeHtml(v) && !isAtomHandle(v) && isIterable(v)) {
    // SAFETY: `isIterable` verified `v` implements `[Symbol.iterator]`.
    for (const item of v as Iterable<View>) {
      pushFlat(item, out);
    }

    return;
  }

  out.push(v);
};

const flattenChildArray = (children: View[]): View[] => {
  for (let i = 0; i < children.length; i += 1) {
    if (needsFlatten(children[i])) {
      const out: View[] = [];

      for (let j = 0; j < i; j += 1) {
        out.push(children[j]);
      }

      for (let j = i; j < children.length; j += 1) {
        pushFlat(children[j], out);
      }

      return out;
    }
  }

  return children;
};

const flattenRootView = (view: View): View[] => {
  if (Array.isArray(view)) {
    return flattenChildArray(view);
  }

  if (isVNode(view) && view.type === Fragment) {
    return flattenChildArray(view.children);
  }

  if (needsFlatten(view)) {
    const out: View[] = [];
    pushFlat(view, out);

    return out;
  }

  return [view];
};

const nextAnchorAfter = (list: MountedNode[], fromIdx: number): Node | null =>
  list[fromIdx]?.dom ?? null;

const appendMounted = (parent: ParentNode, m: MountedNode): void => {
  if (m.kind === KIND_RAW) {
    for (const n of m.nodes) {
      parent.append(n);
    }

    return;
  }

  parent.append(m.dom);
};

const placeMounted = (
  parent: Element,
  m: MountedNode,
  ref: Node | null
): void => {
  if (m.kind === KIND_RAW) {
    for (const n of m.nodes) {
      place(parent, n, ref);
    }

    return;
  }

  place(parent, m.dom, ref);
};

const removeMounted = (m: MountedNode): void => {
  if (m.kind === KIND_RAW) {
    for (const n of m.nodes) {
      // SAFETY: DOM nodes in raw fragments implement ChildNode.remove().
      (n as ChildNode).remove();
    }

    return;
  }

  m.dom.remove();
};

const mountElementView = (
  view: VNode,
  fiber: FiberLocal,
  parentNs: string | undefined,
  ctx: PaintCtx
): MountedEl => {
  // SAFETY: non-Fragment, non-function VNode.type is a string tag.
  const tag = view.type as string;
  const ns = childNsFor(tag, parentNs);

  const el = ns
    ? document.createElementNS(ns, tag)
    : document.createElement(tag);

  if (hasKey(view)) {
    el.setAttribute(KEY_ATTR, String(view.key));
  }

  const isTextarea = el.localName === "textarea";
  const deferValue = isTextarea || el.localName === "select";

  let hasDynamic = applyMountProps(el, view.props, fiber, ns, deferValue, ctx);

  const rawChildren = view.children;
  const len = isTextarea && hasExplicitValue(view) ? 0 : rawChildren.length;
  let text: string | undefined;
  let mountedChildren: MountedNode[] | undefined;

  if (len === 1 && isPrimitiveText(rawChildren[0])) {
    text = String(rawChildren[0]);
    el.textContent = text;
  } else if (len > 0) {
    const flat = flattenChildArray(rawChildren);
    mountedChildren = [];

    if (flat.length >= 9) {
      mountRange(
        el,
        flat,
        0,
        flat.length - 1,
        null,
        mountedChildren,
        fiber,
        ns,
        ctx
      );
      hasDynamic ||= mountedChildren.some((child) => child.hasDynamic);
    } else {
      for (const item of flat) {
        const child = mountView(item, fiber, el, ns, ctx);
        appendMounted(el, child);
        hasDynamic ||= child.hasDynamic;
        mountedChildren.push(child);
      }
    }
  }

  if (deferValue && applyDeferredFormValue(el, view.props, fiber)) {
    hasDynamic = true;
  }

  return {
    children: mountedChildren,
    dom: el,
    hasDynamic:
      hasDynamic ||
      view.props.open !== undefined ||
      (len > 0 && (isTextarea || view.props.contenteditable !== undefined)),
    key: hasKey(view) ? view.key : undefined,
    kind: KIND_EL,
    tag,
    text,
    vnode: view,
  };
};

const makeTextNode = (text: string): MountedText => ({
  dom: document.createTextNode(text),
  hasDynamic: false,
  key: undefined,
  kind: KIND_TEXT,
  text,
});

const mountView = (
  view: View,
  fiber: FiberLocal,
  parent: Element,
  parentNs: string | undefined,
  ctx: PaintCtx
): MountedNode => {
  if (skip(view)) {
    return makeTextNode("");
  }

  if (isString(view)) {
    return makeTextNode(view);
  }

  if (isNumber(view) || isBigInt(view)) {
    return makeTextNode(String(view));
  }

  if (isVNode(view) && !isFunction(view.type)) {
    return mountElementView(view, fiber, parentNs, ctx);
  }

  if (isUnsafeHtml(view)) {
    const nodes = createRawNodes(view.html, parent);

    return {
      dom: nodes[0],
      hasDynamic: false,
      html: view.html,
      key: undefined,
      kind: KIND_RAW,
      nodes,
    };
  }

  return materializeHole(view, fiber, ctx);
};

const replaceMountedNode = (
  parent: Element,
  prev: MountedNode,
  nextView: View,
  fiber: FiberLocal,
  parentNs: string | undefined,
  ctx: PaintCtx
): MountedNode => {
  const fresh = mountView(nextView, fiber, parent, parentNs, ctx);
  placeMounted(parent, fresh, prev.dom);
  removeMounted(prev);

  return fresh;
};

const patchSingleTextChild = (
  prev: MountedEl,
  el: Element,
  nextText: string
): void => {
  const first = el.firstChild;

  if (first?.nodeType === 3 && !first.nextSibling) {
    if (first.nodeValue !== nextText) {
      first.nodeValue = nextText;
    }
  } else if (first || nextText) {
    el.textContent = nextText;
  }

  prev.text = nextText;
};

const patchElementChildren = (
  prev: MountedEl,
  el: Element,
  rawNext: View[],
  fiber: FiberLocal,
  ns: string | undefined,
  ctx: PaintCtx
): boolean => {
  const nextLen = rawNext.length;

  if (prev.text !== undefined && nextLen === 1 && isPrimitiveText(rawNext[0])) {
    patchSingleTextChild(prev, el, String(rawNext[0]));

    return false;
  }

  if (prev.text === undefined && !prev.children && nextLen === 0) {
    return false;
  }

  let prevChildren = prev.children;

  if (prev.text !== undefined) {
    const existing = el.firstChild;

    prevChildren =
      existing?.nodeType === 3
        ? [
            {
              // SAFETY: nodeType === 3 is Text.
              dom: existing as Text,
              hasDynamic: false,
              key: undefined,
              kind: KIND_TEXT,
              text: prev.text,
            },
          ]
        : EMPTY_MOUNTED;

    prev.text = undefined;
  }

  const flatNext = flattenChildArray(rawNext);

  const patched = patchChildren(
    el,
    prevChildren ?? EMPTY_MOUNTED,
    flatNext,
    fiber,
    ns,
    ctx
  );

  prev.children = patched.length > 0 ? patched : undefined;

  for (const child of patched) {
    if (child.hasDynamic) {
      return true;
    }
  }

  return false;
};

const morphLiveChildren = (
  prev: MountedEl,
  next: VNode,
  fiber: FiberLocal,
  ctx: PaintCtx
): void => {
  // User edits may have replaced arbitrary descendants. From now on match
  // this element's children against live DOM, retaining unchanged caret nodes.
  prev.morphChildren = true;
  prev.children = undefined;
  prev.text = undefined;

  if (
    isEditable(next.props.contenteditable) &&
    !next.children.length &&
    !prev.vnode.children.length
  ) {
    return;
  }

  const scratch = document.createElement("div");
  const inner = { ...fiber, root: prev.dom, wasHydrated: true };

  for (const child of next.children) {
    scratch.append(...ctx.materialize(child, inner));
  }

  morphInner(prev.dom, scratch);
};

const isEditable = (ce: PropValue): boolean =>
  ce !== undefined && ce !== null && ce !== false && ce !== "false";

// A preserved subtree is not visited by reconciliation. Keep its child
// fibers and reserve their unkeyed component slots in the parent frame.
const retainChildren = (el: Element, fiber: FiberLocal): void => {
  for (const { fiber: child } of fiber.holes) {
    if (child && el.contains(child.root)) {
      child.seen = fiber.gen;
    }
  }

  const frame = fiber.componentFrame;

  if (frame) {
    while (
      frame.i < frame.slots.length &&
      el.contains(frame.slots[frame.i].hole.root)
    ) {
      frame.i += 1;
    }
  }
};

const patchTextarea = (
  prev: MountedEl,
  next: VNode,
  el: HTMLTextAreaElement,
  fiber: FiberLocal,
  ns: string | undefined,
  ctx: PaintCtx
): void => {
  // A controlled value owns both the live value and the default text.
  // Don't rebuild fallback text (or reset the caret) before applying it.
  if (hasExplicitValue(next)) {
    prev.children = undefined;
    prev.text = undefined;

    return;
  }

  if (hasExplicitValue(prev.vnode) && next.children.length > 0) {
    // defaultValue created a text node outside the mounted child list.
    prev.text = el.defaultValue;
  }

  patchElementChildren(prev, el, next.children, fiber, ns, ctx);

  if (next.children.length > 0 && el.value !== el.textContent) {
    el.value = el.textContent;
  }
};

const patchElementNode = (
  prev: MountedEl,
  next: VNode,
  fiber: FiberLocal,
  parentNs: string | undefined,
  ctx: PaintCtx
): MountedEl => {
  if (prev.vnode === next && !prev.hasDynamic) {
    return prev;
  }

  const el = prev.dom;
  const ns = childNsFor(prev.tag, parentNs);
  const isSelect = prev.tag === "select" || prev.tag === "SELECT";
  const isTextarea = el instanceof HTMLTextAreaElement;
  const preserve = el.getAttribute(PRESERVE_ATTR);

  let hasDynamic = patchProps(
    el,
    prev.vnode.props,
    next.props,
    fiber,
    ns,
    isSelect || isTextarea,
    preserve,
    ctx
  );

  const ce = next.props.contenteditable;
  hasDynamic ||= next.props.open !== undefined;

  const incoming = next.props[PRESERVE_ATTR];

  const keepChildren =
    isPreserved(preserve, "children") ||
    (isString(incoming) && isPreserved(incoming, "children"));

  if (keepChildren) {
    retainChildren(el, fiber);
    // External edits can replace or merge nodes. Once control returns,
    // reconcile against live children, never the stale mounted records.
    prev.morphChildren = true;
    hasDynamic = true;
  } else if (isTextarea) {
    patchTextarea(prev, next, el, fiber, ns, ctx);
    hasDynamic ||= next.children.length > 0;
  } else if (prev.morphChildren || isEditable(ce)) {
    morphLiveChildren(prev, next, fiber, ctx);
    hasDynamic = true;
  } else if (patchElementChildren(prev, el, next.children, fiber, ns, ctx)) {
    hasDynamic = true;
  }

  if (
    (isSelect || isTextarea) &&
    applyDeferredFormValue(el, next.props, fiber)
  ) {
    hasDynamic = true;
  }

  prev.vnode = next;
  prev.hasDynamic = hasDynamic;

  return prev;
};

const patchTextNode = (
  parent: Element,
  prev: MountedText,
  next: View,
  fiber: FiberLocal,
  parentNs: string | undefined,
  ctx: PaintCtx
): MountedNode => {
  if (skip(next) || isPrimitiveText(next)) {
    const text = skip(next) ? "" : String(next);

    if (prev.dom.nodeValue !== text) {
      prev.dom.nodeValue = text;
    }

    prev.text = text;

    return prev;
  }

  return replaceMountedNode(parent, prev, next, fiber, parentNs, ctx);
};

const patchHoleNode = (
  parent: Element,
  prev: MountedHole,
  next: View,
  fiber: FiberLocal,
  parentNs: string | undefined,
  ctx: PaintCtx
): MountedNode => {
  if (
    skip(next) ||
    isPrimitiveText(next) ||
    (isVNode(next) && !isFunction(next.type)) ||
    isUnsafeHtml(next)
  ) {
    return replaceMountedNode(parent, prev, next, fiber, parentNs, ctx);
  }

  const slot = materializeHole(next, fiber, ctx, prev);

  if (slot !== prev) {
    place(parent, slot.dom, prev.dom);
    prev.dom.remove();
  }

  return slot;
};

const patchNode = (
  parent: Element,
  prev: MountedNode,
  next: View,
  fiber: FiberLocal,
  parentNs: string | undefined,
  ctx: PaintCtx
): MountedNode => {
  if (prev.kind === KIND_EL) {
    return isVNode(next) && next.type === prev.tag
      ? patchElementNode(prev, next, fiber, parentNs, ctx)
      : replaceMountedNode(parent, prev, next, fiber, parentNs, ctx);
  }

  if (prev.kind === KIND_TEXT) {
    return patchTextNode(parent, prev, next, fiber, parentNs, ctx);
  }

  if (prev.kind === KIND_HOLE) {
    return patchHoleNode(parent, prev, next, fiber, parentNs, ctx);
  }

  if (isUnsafeHtml(next) && prev.html === next.html) {
    return prev;
  }

  return replaceMountedNode(parent, prev, next, fiber, parentNs, ctx);
};

// A template lives for one detached batch only. Never clone custom elements,
// media, forms or opaque subtrees: creating them can have observable effects.
const CLONEABLE =
  /^(?:a|article|b|br|code|dd|div|dl|dt|em|h[1-6]|i|li|ol|p|pre|section|small|span|strong|table|tbody|td|th|tr|ul)$/u;

interface Template {
  sample: MountedEl;
  props: number;
  children: Template[];
}

const templateFor = (node: MountedNode): Template | undefined => {
  if (
    node.kind !== KIND_EL ||
    node.hasDynamic ||
    !CLONEABLE.test(node.tag) ||
    node.text === "" ||
    node.vnode.children.length !==
      (node.children?.length ?? (node.text === undefined ? 0 : 1))
  ) {
    return undefined;
  }

  const children: Template[] = [];

  if (node.children) {
    for (const child of node.children) {
      const part = templateFor(child);

      if (!part) {
        return undefined;
      }

      children.push(part);
    }
  }

  const { props } = node.vnode;

  if (Object.hasOwn(props, "is") || Object.hasOwn(props, KEY_ATTR)) {
    return undefined;
  }

  return { children, props: Object.keys(props).length, sample: node };
};

const toggleKey = (dom: Element, key: string | number | undefined): void => {
  if (key === undefined) {
    dom.removeAttribute(KEY_ATTR);
  } else {
    dom.setAttribute(KEY_ATTR, String(key));
  }
};

const bindCloneProps = (
  template: Template,
  props: PropBag,
  dom: Element,
  fiber: FiberLocal
): boolean => {
  const original = template.sample.vnode.props;
  let count = 0;
  let hasEvents = false;

  for (const k in props) {
    if (!Object.hasOwn(props, k)) {
      continue;
    }

    count += 1;

    if (!Object.hasOwn(original, k)) {
      return false;
    }

    const value = props[k];

    if (isFunction(value)) {
      const event = eventTypeFromProp(k);

      if (!event) {
        return false;
      }

      hasEvents = true;
    } else if (!Object.is(value, original[k])) {
      return false;
    }
  }

  if (hasEvents) {
    bindEvents(dom, props, fiber);
  }

  return count === template.props;
};

// Only text, keys and listeners may vary. Attribute differences fall back
// to the normal mount path (including URL, style and event sanitization).
const bindClone = (
  template: Template,
  view: View,
  dom: Element,
  fiber: FiberLocal
): MountedEl | undefined => {
  const { sample } = template;

  if (
    !isVNode(view) ||
    view.type !== sample.tag ||
    view.children.length !== sample.vnode.children.length
  ) {
    return undefined;
  }

  if (!bindCloneProps(template, view.props, dom, fiber)) {
    return undefined;
  }

  const key = view.key ?? undefined;

  if (key !== sample.key) {
    toggleKey(dom, key);
  }

  let children: MountedNode[] | undefined;
  let text: string | undefined;

  if (sample.text !== undefined) {
    const [child] = view.children;

    if (!isPrimitiveText(child)) {
      return undefined;
    }

    text = String(child);

    if (text !== sample.text && dom.firstChild) {
      dom.firstChild.nodeValue = text;
    }
  } else if (template.children.length > 0) {
    children = [];
    let cursor = dom.firstElementChild;

    for (const part of template.children) {
      if (!cursor) {
        return undefined;
      }

      const child = bindClone(
        part,
        view.children[children.length],
        cursor,
        fiber
      );

      if (!child) {
        return undefined;
      }

      children.push(child);
      cursor = cursor.nextElementSibling;
    }
  }

  return {
    children,
    dom,
    hasDynamic: false,
    key,
    kind: KIND_EL,
    tag: sample.tag,
    text,
    vnode: view,
  };
};

const mountRange = (
  parent: Element,
  nextViews: View[],
  start: number,
  end: number,
  anchor: Node | null,
  result: MountedNode[],
  fiber: FiberLocal,
  ns: string | undefined,
  ctx: PaintCtx
): void => {
  if (end === start) {
    const m = mountView(nextViews[start], fiber, parent, ns, ctx);
    placeMounted(parent, m, anchor);
    result[start] = m;

    return;
  }

  const frag = document.createDocumentFragment();
  const first = mountView(nextViews[start], fiber, parent, ns, ctx);
  appendMounted(frag, first);
  result[start] = first;
  let template = !ns && end - start >= 8 ? templateFor(first) : undefined;

  for (let i = start + 1; i <= end; i += 1) {
    let m: MountedNode | undefined;

    if (template) {
      // SAFETY: cloning a native HTML element yields the same element type.
      const copy = template.sample.dom.cloneNode(true) as Element;
      m = bindClone(template, nextViews[i], copy, fiber);

      if (!m) {
        template = undefined;
      }
    }

    m ??= mountView(nextViews[i], fiber, parent, ns, ctx);
    appendMounted(frag, m);
    result[i] = m;
  }

  if (anchor === null) {
    parent.append(frag);
  } else {
    // SAFETY: anchors in live element children implement ChildNode.before().
    (anchor as ChildNode).before(frag);
  }
};

const sameStaticRow = (node: MountedNode, view: View): node is MountedEl =>
  node.kind === KIND_EL && !node.hasDynamic && node.vnode === view;

const swapMemoized = (
  parent: Element,
  prevList: MountedNode[],
  nextViews: View[],
  start: number,
  end: number
): boolean => {
  const a = prevList[start];
  const b = prevList[end - 1];

  if (
    end - start < 2 ||
    !sameStaticRow(a, nextViews[end - 1]) ||
    !sameStaticRow(b, nextViews[start]) ||
    a.key === undefined ||
    b.key === undefined
  ) {
    return false;
  }

  for (let i = start + 1; i < end - 1; i += 1) {
    if (!sameStaticRow(prevList[i], nextViews[i])) {
      return false;
    }
  }

  const after = b.dom.nextSibling;
  place(parent, b.dom, a.dom);
  place(parent, a.dom, after);
  prevList[start] = b;
  prevList[end - 1] = a;

  return true;
};

const matchChildren = (
  prevList: MountedNode[],
  nextViews: View[],
  start: number,
  oldEnd: number,
  newEnd: number
) => {
  const keyed = new Map<PatchKey, number>();

  for (let i = start; i < oldEnd; i += 1) {
    const { key } = prevList[i];

    if (key !== undefined) {
      keyed.set(key, i);
    }
  }

  const positions: (number | undefined)[] = [];
  const retained = new Uint8Array(oldEnd - start);
  let unkeyed = start;
  let max = -1;
  let moved = false;

  for (let i = start; i < newEnd; i += 1) {
    const key = viewKey(nextViews[i]);
    let index: number | undefined;

    if (key === undefined) {
      while (unkeyed < oldEnd && prevList[unkeyed].key !== undefined) {
        unkeyed += 1;
      }

      if (unkeyed < oldEnd) {
        index = unkeyed;
        unkeyed += 1;
      }
    } else {
      index = keyed.get(key);

      if (index !== undefined && retained[index - start]) {
        index = undefined;
      }
    }

    positions.push(index);

    if (index !== undefined) {
      retained[index - start] = 1;
      moved ||= index < max;
      max = Math.max(max, index);
    }
  }

  return {
    disjoint: max < 0,
    positions,
    retained,
    stable: moved ? stableSet(positions) : undefined,
  };
};

const commonStaticSuffix = (
  prev: MountedNode[],
  next: View[],
  start: number
): number => {
  const max = Math.min(prev.length, next.length) - start;
  let length = 0;

  while (length < max) {
    const node = prev[prev.length - length - 1];

    if (
      node.key === undefined ||
      !sameStaticRow(node, next[next.length - length - 1])
    ) {
      break;
    }

    length += 1;
  }

  return length;
};

// Match first, then render left-to-right. Component slots are consumed in
// render order even when their hosts are placed from the end of the list.
const patchKeyedChildren = (
  parent: Element,
  prevList: MountedNode[],
  nextViews: View[],
  fiber: FiberLocal,
  ns: string | undefined,
  ctx: PaintCtx,
  start: number
): MountedNode[] => {
  const suffix = commonStaticSuffix(prevList, nextViews, start);
  const oldEnd = prevList.length - suffix;
  const newEnd = nextViews.length - suffix;

  // A swap of two memoized keyed siblings needs no index or LIS. Require
  // an unchanged middle: a deletion or rotation can cost fewer moves.
  if (
    oldEnd === newEnd &&
    swapMemoized(parent, prevList, nextViews, start, oldEnd)
  ) {
    return prevList;
  }

  const result = prevList.slice(0, start);
  result.length = nextViews.length;

  for (let i = newEnd; i < nextViews.length; i += 1) {
    result[i] = prevList[oldEnd + i - newEnd];
  }

  let anchor = nextAnchorAfter(result, newEnd);

  if (oldEnd === start) {
    mountRange(
      parent,
      nextViews,
      start,
      newEnd - 1,
      anchor,
      result,
      fiber,
      ns,
      ctx
    );

    return result;
  }

  if (newEnd === start) {
    for (let i = start; i < oldEnd; i += 1) {
      removeMounted(prevList[i]);
    }

    return result;
  }

  const { disjoint, positions, retained, stable } = matchChildren(
    prevList,
    nextViews,
    start,
    oldEnd,
    newEnd
  );

  if (disjoint && start === 0 && oldEnd === prevList.length) {
    parent.textContent = "";
    mountRange(
      parent,
      nextViews,
      start,
      newEnd - 1,
      null,
      result,
      fiber,
      ns,
      ctx
    );

    return result;
  }

  for (let i = start; i < newEnd; i += 1) {
    const index = positions[i - start];
    result[i] =
      index === undefined
        ? mountView(nextViews[i], fiber, parent, ns, ctx)
        : patchNode(parent, prevList[index], nextViews[i], fiber, ns, ctx);
  }

  for (let i = start; i < oldEnd; i += 1) {
    if (!retained[i - start]) {
      removeMounted(prevList[i]);
    }
  }

  for (let i = newEnd - 1; i >= start; i -= 1) {
    const node = result[i];

    if (
      positions[i - start] === undefined ||
      (stable && !stable.has(i - start))
    ) {
      placeMounted(parent, node, anchor);
    }

    anchor = node.dom;
  }

  return result;
};

const patchChildren = (
  parent: Element,
  prevList: MountedNode[],
  nextViews: View[],
  fiber: FiberLocal,
  ns: string | undefined,
  ctx: PaintCtx
): MountedNode[] => {
  const prevLen = prevList.length;
  const nextLen = nextViews.length;

  if (nextLen === 0) {
    if (prevLen === 0) {
      return EMPTY_MOUNTED;
    }

    if (prevLen === 1) {
      removeMounted(prevList[0]);
    } else {
      parent.textContent = "";
    }

    return EMPTY_MOUNTED;
  }

  if (prevLen === 0) {
    const mounted: MountedNode[] = [];
    mounted.length = nextLen;
    mountRange(
      parent,
      nextViews,
      0,
      nextLen - 1,
      null,
      mounted,
      fiber,
      ns,
      ctx
    );

    return mounted;
  }

  // A changed label, selection or append doesn't change the order. Reuse
  // the mounted array and allocate the keyed diff only at the first mismatch.
  const common = Math.min(prevLen, nextLen);

  for (let i = 0; i < common; i += 1) {
    const prev = prevList[i];
    const next = nextViews[i];

    if (prev.kind === KIND_EL && prev.vnode === next && !prev.hasDynamic) {
      continue;
    }

    if (!sameKey(prev, next)) {
      return patchKeyedChildren(parent, prevList, nextViews, fiber, ns, ctx, i);
    }

    prevList[i] = patchNode(parent, prev, next, fiber, ns, ctx);
  }

  if (nextLen > prevLen) {
    mountRange(
      parent,
      nextViews,
      prevLen,
      nextLen - 1,
      null,
      prevList,
      fiber,
      ns,
      ctx
    );
  } else if (prevLen > nextLen) {
    for (let i = nextLen; i < prevLen; i += 1) {
      removeMounted(prevList[i]);
    }

    prevList.length = nextLen;
  }

  return prevList;
};

/** Direct VNode-to-DOM painter for non-hydrating client fibers. */
export const paintDirect = (
  fiber: FiberLocal,
  view: View,
  ctx: PaintCtx
): void => {
  // SAFETY: DOM fiber roots are Elements (mount host or hole host).
  const root = fiber.root as Element;

  if (fiber.mounted === undefined && root.hasChildNodes()) {
    root.textContent = "";
  }

  // SAFETY: `fiber.mounted` stores MountedNode[] produced by `paintDirect`.
  const prevMounted =
    (fiber.mounted as MountedNode[] | undefined) ?? EMPTY_MOUNTED;

  const flatNext = flattenRootView(view);

  const focus =
    prevMounted.length > 0 &&
    document.activeElement !== null &&
    document.activeElement !== document.body &&
    root.contains(document.activeElement)
      ? snapshotFocus()
      : undefined;

  const rootNs =
    root.namespaceURI === SVG_NS || root.namespaceURI === MATHML_NS
      ? root.namespaceURI
      : undefined;

  fiber.mounted = patchChildren(
    root,
    prevMounted,
    flatNext,
    fiber,
    rootNs,
    ctx
  );

  if (focus !== undefined) {
    restoreFocus(focus);
  }
};
