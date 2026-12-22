import { adoptEvents } from "./events.ts";
import { holeFiberByHost } from "./paint-core.ts";
import type { FormControlKey } from "./paint-core.ts";
import { KEY_ATTR, SLOT_ATTR } from "./shared.ts";

const PRESERVE_ATTR = "data-morph-preserve";
const STAND_IN_ATTR = "data-ilha-reuse";
const FORM_ATTR = /^(?:value|checked|selected)$/u;

const morphKeyOf = (el: Element): string | null => {
  const k = el.getAttribute(KEY_ATTR);

  if (k !== null) {
    return `k:${k}`;
  }

  const s = el.getAttribute(SLOT_ATTR);

  return s === null ? null : `s:${s}`;
};

/** Whether `data-morph-preserve` on `el` lists `token`. */
const preserves = (el: Element, token: string): boolean =>
  el.getAttribute(PRESERVE_ATTR)?.split(/\s+/u).includes(token) ?? false;

/** Attributes the morph leaves to live state or to code outside the render. */
const keepAttr = (el: Element, name: string): boolean =>
  FORM_ATTR.test(name) ||
  (name === PRESERVE_ATTR ? el.hasAttribute(name) : preserves(el, name));

const syncAttributes = (from: Element, to: Element): void => {
  for (const { name, value } of to.attributes) {
    if (!keepAttr(from, name) && from.getAttribute(name) !== value) {
      from.setAttribute(name, value);
    }
  }

  // getAttributeNames() is a static copy, safe under removeAttribute. A
  // user-opened <details> or <dialog> stays open unless the render sets `open`.
  for (const name of from.getAttributeNames()) {
    if (!to.hasAttribute(name) && name !== "open" && !keepAttr(from, name)) {
      from.removeAttribute(name);
    }
  }
};

interface FocusSnapshot {
  active: HTMLElement;
  selection?: { start: number; end: number | null; dir: string | null };
  /** Caret/selection ranges inside a focused contenteditable. */
  ranges?: Range[];
}

/** Deepest focused element, looking through open shadow roots. */
const deepActiveElement = (): Element | null => {
  let active = document.activeElement;

  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }

  return active;
};

export const snapshotFocus = (): FocusSnapshot | undefined => {
  if (globalThis.document === undefined) {
    return undefined;
  }

  const active = deepActiveElement();

  if (!(active instanceof HTMLElement) || active === document.body) {
    return undefined;
  }

  const snap: FocusSnapshot = { active };

  try {
    if (
      (active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement) &&
      active.selectionStart !== null
    ) {
      snap.selection = {
        dir: active.selectionDirection,
        end: active.selectionEnd,
        start: active.selectionStart,
      };
    }
  } catch {
    /* type=email has no selection API */
  }

  const sel = active.isContentEditable ? document.getSelection() : null;

  if (sel) {
    const ranges: Range[] = [];

    for (let i = 0; i < sel.rangeCount; i += 1) {
      const range = sel.getRangeAt(i);

      if (active.contains(range.startContainer)) {
        ranges.push(range.cloneRange());
      }
    }

    snap.ranges = ranges.length > 0 ? ranges : undefined;
  }

  return snap;
};

export const restoreFocus = (snap: FocusSnapshot | undefined): void => {
  if (!snap?.active.isConnected) {
    return;
  }

  const { active, ranges, selection } = snap;

  try {
    if (deepActiveElement() !== active) {
      active.focus({ preventScroll: true });
      // Refocusing a contenteditable resets its caret.
      const sel = document.getSelection();

      if (ranges && sel && ranges.every((r) => r.startContainer.isConnected)) {
        sel.removeAllRanges();

        for (const r of ranges) {
          sel.addRange(r);
        }
      }
    }

    if (selection) {
      // SAFETY: selection is only recorded for input/textarea elements.
      const el = active as HTMLInputElement;

      if (
        el.selectionStart !== selection.start ||
        el.selectionEnd !== selection.end
      ) {
        // SAFETY: selectionDirection is forward|backward|none when present.
        const dir = (selection.dir ?? "none") as
          | "forward"
          | "backward"
          | "none";

        el.setSelectionRange(selection.start, selection.end, dir);
      }
    }
  } catch {
    /* best-effort */
  }
};

// Reused live nodes (component and atom hosts) never enter the scratch tree a
// render materializes into: moving them there detaches them, which blurs
// inputs, reloads iframes, closes modal dialogs and popovers, and reruns
// custom element lifecycles. The scratch tree holds a stand-in instead, and
// the morph swaps it for the live node where it already sits.
const standIns = new WeakMap<Node, Element>();

/** Live nodes with an outstanding stand-in: the morph must not consume them. */
const claimed = new WeakSet<Node>();

let activeStandIns = 0;

/** Placeholder for a connected live node inside a scratch render tree. */
export const standInFor = (live: Element): Element => {
  const el = document.createElementNS(live.namespaceURI, live.localName);

  for (const name of [SLOT_ATTR, KEY_ATTR]) {
    const v = live.getAttribute(name);

    if (v !== null) {
      el.setAttribute(name, v);
    }
  }

  el.setAttribute(STAND_IN_ATTR, "");
  standIns.set(el, live);
  claimed.add(live);
  activeStandIns += 1;

  return el;
};

const liveOf = (node: Node): Node => {
  const live = standIns.get(node);

  if (!live) {
    return node;
  }

  standIns.delete(node);
  claimed.delete(live);
  activeStandIns -= 1;

  return live;
};

/**
 * Insert `node` before `ref`. Connected nodes move with `moveBefore` where the
 * browser has it, so they keep focus, iframe, dialog, and element state.
 */
export const place = (
  parent: ParentNode,
  node: Node,
  ref: Node | null
): void => {
  if (
    node === ref ||
    (node.parentNode === parent && node.nextSibling === ref)
  ) {
    return;
  }

  // SAFETY: moveBefore is a newer ParentNode method not yet in every lib.dom.
  const movable = parent as ParentNode & {
    moveBefore?: (node: Node, child: Node | null) => void;
  };

  if (node.isConnected && parent.isConnected && movable.moveBefore) {
    try {
      movable.moveBefore(node, ref);

      return;
    } catch {
      /* different root or unsupported node: plain insert */
    }
  }

  // SAFETY: every ParentNode the painter targets is a Node.
  (parent as ParentNode & Node).insertBefore(node, ref);
};

/** Swap stand-ins nested in `node` (now in the document) for live nodes. */
const resolveNested = (node: Node): void => {
  if (
    activeStandIns === 0 ||
    !(node instanceof Element) ||
    !node.firstElementChild
  ) {
    return;
  }

  for (const s of node.querySelectorAll(`[${STAND_IN_ATTR}]`)) {
    const live = liveOf(s);

    if (live !== s && s.parentNode) {
      place(s.parentNode, live, s);
      s.remove();
    }
  }
};

/**
 * Put a rendered node into the live tree: stand-ins become their live nodes,
 * and stand-ins nested in fresh subtrees resolve once the subtree is attached.
 */
const insertRendered = (
  parent: ParentNode,
  node: Node,
  ref: Node | null
): void => {
  const live = liveOf(node);
  place(parent, live, ref);

  if (live === node) {
    resolveNested(node);
  }
};

/** Positions of the longest run of increasing old indexes: those never move. */
export const stableSet = (olds: (number | undefined)[]): Set<number> => {
  const tails: number[] = [];
  const prev: number[] = [];

  for (const [i, idx] of olds.entries()) {
    if (idx === undefined) {
      continue;
    }

    let lo = 0;
    let hi = tails.length;

    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);

      if ((olds[tails[mid] ?? 0] ?? 0) < idx) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    prev[i] = tails[lo - 1] ?? -1;
    tails[lo] = i;
  }

  const stable = new Set<number>();

  for (let k = tails.at(-1) ?? -1; k >= 0; k = prev[k] ?? -1) {
    stable.add(k);
  }

  return stable;
};

/**
 * Make `parent`'s children exactly `nodes` with the fewest moves. Nodes that
 * keep their relative order stay attached. Move hosts out of stale ancestors
 * before removing those ancestors.
 */
export const placeChildren = (parent: Element, rendered: Node[]): void => {
  const focus = snapshotFocus();
  const nodes = rendered.map(liveOf);
  const wanted = new Set(nodes);
  const oldIndex = new Map<Node, number>();
  let hadStale = false;

  for (let child = parent.firstChild; child; child = child.nextSibling) {
    if (wanted.has(child)) {
      oldIndex.set(child, oldIndex.size);
    } else {
      hadStale = true;
    }
  }

  const stable = stableSet(nodes.map((n) => oldIndex.get(n)));
  let next: Node | null = null;

  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i] ?? null;

    if (node && !stable.has(i)) {
      place(parent, node, next);

      if (!oldIndex.has(node)) {
        resolveNested(node);
      }
    }

    next = node;
  }

  if (hadStale) {
    for (let child = parent.firstChild; child;) {
      const after: ChildNode | null = child.nextSibling;

      if (!wanted.has(child)) {
        child.remove();
      }

      child = after;
    }
  }

  restoreFocus(focus);
};

/**
 * Rendered elements that carried a non-null form-control prop, per key.
 * `checked={false}`, `selected={false}` and `<select value>` leave no
 * attribute, so presence alone can't tell a controlled render from an
 * uncontrolled one.
 */
interface TreeMorph {
  morphChildren: (from: Element, to: Element) => void;
}

/** Late-bound: element morphs recurse into children morphed below. */
// SAFETY: morphChildren is assigned at module load, before any morph runs.
const tree = {} as TreeMorph;

const controlledBy: Record<FormControlKey, WeakSet<Element>> = {
  checked: new WeakSet(),
  selected: new WeakSet(),
  value: new WeakSet(),
};

/** Mark a rendered element controlled for `key`: the morph syncs it either way. */
export const markControlled = (el: Element, key: FormControlKey): void => {
  controlledBy[key].add(el);
};

const morphInput = (from: HTMLInputElement, to: HTMLInputElement): void => {
  // Live props beat attributes: a fresh render sets the value it asked for,
  // while the live node may hold user edits. Attribute presence marks
  // controlled renders; uncontrolled inputs keep user edits. Equal values
  // skip the write so a focused input keeps its caret.
  const checked = to.hasAttribute("checked");
  from.toggleAttribute("checked", checked);

  if (
    (checked || controlledBy.checked.has(to)) &&
    from.checked !== to.checked
  ) {
    from.checked = to.checked;
  }

  const value = to.getAttribute("value");

  if (value === null) {
    from.removeAttribute("value");
  } else {
    if (from.getAttribute("value") !== value) {
      from.setAttribute("value", value);
    }

    if (from.value !== to.value) {
      from.value = to.value;
    }
  }
};

const morphTextarea = (
  from: HTMLTextAreaElement,
  to: HTMLTextAreaElement
): void => {
  // Children or a `value` prop are the controlled signal: neither means an
  // uncontrolled box whose live value (user edits) must survive.
  if (
    controlledBy.value.has(to) ||
    to.textContent !== "" ||
    from.textContent !== to.textContent
  ) {
    if (from.value !== to.value) {
      from.value = to.value;
    }

    if (from.textContent !== to.textContent) {
      from.textContent = to.textContent;
    }
  }
};

const morphSelect = (from: HTMLSelectElement, to: HTMLSelectElement): void => {
  const controlled =
    controlledBy.value.has(to) ||
    [...to.options].some((o) => controlledBy.selected.has(o));

  if (controlled) {
    // Moving keyed options into `from` drains the live `to.options` collection.
    const selected = Array.from(to.options, (o) => o.selected);
    tree.morphChildren(from, to);

    for (const [i, want] of selected.entries()) {
      const option = from.options[i];

      if (option.selected !== want) {
        option.selected = want;
      }
    }

    return;
  }

  const before = new Map(
    [...from.options].map((o) => [o, [o.hasAttribute("selected"), o.selected]])
  );

  tree.morphChildren(from, to);
  const options = [...from.options];

  // Changed `selected` attributes win; otherwise keep the user's selection.
  const attrsChanged = options.some(
    (o) => o.hasAttribute("selected") !== (before.get(o)?.[0] ?? false)
  );

  for (const o of options) {
    const want = attrsChanged
      ? o.hasAttribute("selected")
      : (before.get(o)?.[1] ?? o.selected);

    if (o.selected !== want) {
      o.selected = want;
    }
  }
};

/** Rendered element → the live element the morph kept in its place. */
const adoptedBy = new WeakMap<Element, Element>();

/** The element a rendered element ended up as in the document. */
export const committedElement = (el: Element): Element =>
  adoptedBy.get(el) ?? el;

/** Swap `fromNode` for a rendered node without ever detaching live nodes. */
const replaceRendered = (fromNode: ChildNode, toNode: Node): void => {
  if (fromNode.parentNode) {
    insertRendered(fromNode.parentNode, toNode, fromNode);
    fromNode.remove();
  }
};

/**
 * While hydrating, a fresh slot host that matches its server host keeps the
 * server host: the hole fiber re-roots onto it, and the child's first paint
 * morphs into the server content. Mismatched hosts replace, as before.
 */
let hydrating = false;

const morphElementPair = (from: Element, to: Element): void => {
  const toSlot = to.getAttribute(SLOT_ATTR);

  if (toSlot !== null && hydrating) {
    // A fresh slot host meets its server host. When the tags and slot ids
    // match, keep the server host: re-root the hole fiber onto it and mark
    // it for hydration, so the child's first paint morphs into the server
    // content instead of mounting from scratch. Animations, focus, media,
    // and form state survive. Anything else replaces, as before.
    if (
      from.localName === to.localName &&
      from.getAttribute(SLOT_ATTR) === toSlot
    ) {
      const hole = holeFiberByHost.get(to);

      if (hole !== undefined && !hole.closed && hole.root === to) {
        hole.root = from;
        hole.hydrate = true;
        // A stream can paint into the fresh host before the morph reaches
        // it; that record belongs to the discarded host.
        hole.mounted = undefined;
        adoptedBy.set(to, from);
        adoptEvents(from, to);

        return;
      }
    }

    replaceRendered(from, to);

    return;
  }

  if (from.localName !== to.localName) {
    replaceRendered(from, to);

    return;
  }

  if (toSlot !== null) {
    // The same hole host keeps its live node; a new hole's fiber is rooted
    // in `to`, so install it.
    if (from.getAttribute(SLOT_ATTR) !== toSlot) {
      replaceRendered(from, to);
    }

    return;
  }

  adoptedBy.set(to, from);
  adoptEvents(from, to);
  // `data-morph-preserve="children"` hands the subtree to code outside the
  // render after the first paint. A contenteditable the render leaves empty
  // is uncontrolled: the user's content and caret survive.
  const mode = to.getAttribute("contenteditable");

  const keepChildren =
    preserves(from, "children") ||
    preserves(to, "children") ||
    (mode !== null &&
      mode !== "false" &&
      !to.hasChildNodes() &&
      from.getAttribute("contenteditable") === mode);

  syncAttributes(from, to);

  if (from instanceof HTMLInputElement) {
    // SAFETY: localName matched, so `to` is an input too.
    morphInput(from, to as HTMLInputElement);
  } else if (from instanceof HTMLSelectElement) {
    // SAFETY: localName matched, so `to` is a select too.
    morphSelect(from, to as HTMLSelectElement);
  } else if (keepChildren) {
    // Left to code outside the render.
  } else if (from instanceof HTMLTextAreaElement) {
    // SAFETY: localName matched, so `to` is a textarea too.
    morphTextarea(from, to as HTMLTextAreaElement);
  } else {
    tree.morphChildren(from, to);
  }
};

const morphChild = (
  parent: Element,
  from: ChildNode | undefined,
  to: ChildNode
): void => {
  // A stand-in keeps its live node where it sits, or moves it here. A claimed
  // node is a reused host a later stand-in still wants: render in front of it
  // rather than morphing it into something else.
  if (standIns.has(to) || !from || claimed.has(from)) {
    insertRendered(parent, to, from ?? null);
  } else if (from.nodeType !== to.nodeType) {
    replaceRendered(from, to);
  } else if (from instanceof Element) {
    // SAFETY: nodeType matched, so `to` is an Element too.
    morphElementPair(from, to as Element);
  } else if (from.nodeValue !== to.nodeValue) {
    from.nodeValue = to.nodeValue;
  }
};

interface KeyedMatches {
  matchedFrom: (ChildNode | undefined)[];
  usedFrom: Set<ChildNode>;
}

interface MorphedPair {
  node: ChildNode;
  oldIdx: number | undefined;
}

const matchKeyedNodes = (
  fromNodes: ChildNode[],
  fromIndex: Map<Node, number>,
  toNodes: ChildNode[],
  fromByKey: Map<string, Element>
): KeyedMatches => {
  const matchedFrom: (ChildNode | undefined)[] = [];
  const usedFrom = new Set<ChildNode>();

  for (let i = 0; i < toNodes.length; i += 1) {
    const to = toNodes[i];

    if (standIns.has(to)) {
      // SAFETY: stand-in live targets are always ChildNodes (Elements).
      const live = liveOf(to) as ChildNode;

      if (fromIndex.has(live)) {
        matchedFrom[i] = live;
        usedFrom.add(live);
      } else {
        toNodes[i] = live;
      }

      continue;
    }

    const toKey = to instanceof Element ? morphKeyOf(to) : null;

    if (toKey !== null) {
      const hit = fromByKey.get(toKey);

      if (hit && !usedFrom.has(hit)) {
        fromByKey.delete(toKey);
        matchedFrom[i] = hit;
        usedFrom.add(hit);
      }
    }
  }

  let unkeyedCursor = 0;

  for (let i = 0; i < toNodes.length; i += 1) {
    if (matchedFrom[i] !== undefined) {
      continue;
    }

    const to = toNodes[i];

    if (to instanceof Element && morphKeyOf(to) !== null) {
      continue;
    }

    while (unkeyedCursor < fromNodes.length) {
      const cand = fromNodes[unkeyedCursor];
      unkeyedCursor += 1;

      if (
        !usedFrom.has(cand) &&
        !claimed.has(cand) &&
        !(cand instanceof Element && morphKeyOf(cand) !== null)
      ) {
        matchedFrom[i] = cand;
        usedFrom.add(cand);
        break;
      }
    }
  }

  return { matchedFrom, usedFrom };
};

const morphMatchedPair = (
  from: ChildNode | undefined,
  to: ChildNode,
  fromIndex: Map<Node, number>
): MorphedPair => {
  if (from === undefined) {
    return { node: to, oldIdx: undefined };
  }

  if (from === to) {
    return { node: from, oldIdx: fromIndex.get(from) };
  }

  if (from.nodeType !== to.nodeType) {
    replaceRendered(from, to);

    return { node: to, oldIdx: undefined };
  }

  if (from instanceof Element) {
    const prevParent = from.parentNode;
    // SAFETY: nodeType matched, so `to` is an Element too.
    morphElementPair(from, to as Element);

    return from.parentNode === prevParent
      ? { node: from, oldIdx: fromIndex.get(from) }
      : { node: to, oldIdx: undefined };
  }

  if (from.nodeValue !== to.nodeValue) {
    from.nodeValue = to.nodeValue;
  }

  return { node: from, oldIdx: fromIndex.get(from) };
};

const morphKeyedChildren = (
  fromParent: Element,
  toNodes: ChildNode[],
  fromByKey: Map<string, Element>
): void => {
  const fromNodes = [...fromParent.childNodes];
  const fromIndex = new Map<Node, number>();

  for (const [i, node] of fromNodes.entries()) {
    fromIndex.set(node, i);
  }

  // Matching consumes top-level stand-ins. Remember whether any host
  // might need to move out of an old container before clearing it.
  const canClear = activeStandIns === 0;

  const { matchedFrom, usedFrom } = matchKeyedNodes(
    fromNodes,
    fromIndex,
    toNodes,
    fromByKey
  );

  const cleared = canClear && usedFrom.size === 0 && fromNodes.length > 1;

  if (cleared) {
    fromParent.textContent = "";
  }

  // Morph matched pairs in place before positioning with minimal LIS moves.
  const olds: (number | undefined)[] = [];
  const finalNodes: ChildNode[] = [];

  for (let i = 0; i < toNodes.length; i += 1) {
    const { node, oldIdx } = morphMatchedPair(
      matchedFrom[i],
      toNodes[i],
      fromIndex
    );

    finalNodes.push(node);
    olds.push(oldIdx);
  }

  const stable = stableSet(olds);
  let next: Node | null = null;

  for (let i = finalNodes.length - 1; i >= 0; i -= 1) {
    const node = finalNodes[i];

    if (!stable.has(i)) {
      if (olds[i] === undefined) {
        insertRendered(fromParent, node, next);
      } else {
        place(fromParent, node, next);
      }
    }

    next = node;
  }

  if (!cleared && usedFrom.size < fromNodes.length) {
    // Retained hosts moved out during positioning; now stale containers can go.
    for (const node of fromNodes) {
      if (
        !usedFrom.has(node) &&
        !claimed.has(node) &&
        node.parentNode === fromParent
      ) {
        node.remove();
      }
    }
  }
};

tree.morphChildren = (fromParent, toParent) => {
  const toNodes = [...toParent.childNodes];
  const fromByKey = new Map<string, Element>();

  for (const child of fromParent.children) {
    const k = morphKeyOf(child);

    if (k !== null && !fromByKey.has(k)) {
      fromByKey.set(k, child);
    }
  }

  if (fromByKey.size > 0) {
    morphKeyedChildren(fromParent, toNodes, fromByKey);

    return;
  }

  for (let i = 0; i < toNodes.length; i += 1) {
    morphChild(fromParent, fromParent.childNodes[i], toNodes[i]);
  }

  while (fromParent.childNodes.length > toNodes.length) {
    fromParent.lastChild?.remove();
  }
};

/** Morph `from`'s children into `to`'s, keeping focus and selection. */
export const morphInner = (from: Element, to: Element): void => {
  const focus = snapshotFocus();
  tree.morphChildren(from, to);
  restoreFocus(focus);
};

/** Morph the first client render into server markup, adopting matching slot hosts. */
export const hydrateInner = (from: Element, to: Element): void => {
  hydrating = true;

  try {
    morphInner(from, to);
  } finally {
    hydrating = false;
  }
};
